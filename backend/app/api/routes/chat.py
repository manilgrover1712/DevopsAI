import json
from fastapi import APIRouter, Depends
from fastapi import HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from jose import JWTError
from app.db.session import get_db, AsyncSessionLocal
from app.models.user import User
from app.models.chat import ChatMessage
from app.schemas.chat import ChatRequest, ChatResponse, ChatHistoryResponse
from app.core.deps import get_current_user
from app.services.ai_service import chat_with_ai, chat_with_ai_stream
from app.config import get_settings
from app.core.action_tokens import create_action_token, decode_action_token
from app.services.tool_router import propose_action, action_to_dict
from app.services.tool_executor import build_plan_md, execute_action

router = APIRouter(prefix="/chat", tags=["Chat"])
settings = get_settings()


@router.post("", response_model=ChatResponse)
async def send_message(
    request: ChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    proposed_plan = None

    # Confirm an action token
    if request.confirm_action and request.action_token:
        try:
            payload = decode_action_token(request.action_token)
        except JWTError:
            raise HTTPException(status_code=400, detail="Invalid or expired action token")

        if int(payload.get("sub")) != current_user.id:
            raise HTTPException(status_code=403, detail="Action token does not belong to this user")

        action_dict = payload.get("act") or {}
        try:
            from app.schemas.tools import ProposedAction
            action = ProposedAction(**action_dict)
        except Exception:
            raise HTTPException(status_code=400, detail="Malformed action token payload")

        if action.type in ("k8s_scale_deployment", "k8s_restart_deployment") and not settings.enable_k8s_write_actions:
            raise HTTPException(status_code=403, detail="Kubernetes write actions are disabled (ENABLE_K8S_WRITE_ACTIONS=false)")

        try:
            tool_output = await execute_action(action, actor_id=current_user.id)
        except Exception as e:
            raise HTTPException(status_code=400, detail=str(e))
        ai_response = tool_output
    else:
        action = propose_action(request.message)
        if action:
            token = create_action_token(current_user.id, action_to_dict(action))
            plan_md = build_plan_md(action)
            proposed_plan = {"action_token": token, "action": action, "plan_md": plan_md}
            ai_response = plan_md
        else:
            ai_response = await chat_with_ai(request.message, user_id=current_user.id, db=db)

    # Save to history
    chat_msg = ChatMessage(
        user_id=current_user.id,
        message=request.message,
        response=ai_response,
    )
    db.add(chat_msg)
    await db.commit()
    await db.refresh(chat_msg)

    if proposed_plan:
        # Attach non-persisted metadata for the UI
        return ChatResponse(
            id=chat_msg.id,
            message=chat_msg.message,
            response=chat_msg.response,
            timestamp=chat_msg.timestamp,
            proposed_action=proposed_plan,
        )
    return chat_msg


@router.post("/stream")
async def stream_message(
    request: ChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """SSE streaming chat — emits token/action/error frames, then [DONE]."""
    user_id = current_user.id
    message = request.message

    action = propose_action(message)
    if action:
        token = create_action_token(user_id, action_to_dict(action))
        plan_md = build_plan_md(action)

        async def action_stream():
            frame = json.dumps({
                "type": "action",
                "action_token": token,
                "action_type": action.type,
                "plan_md": plan_md,
            })
            yield f"data: {frame}\n\n"
            yield "data: [DONE]\n\n"

        return StreamingResponse(action_stream(), media_type="text/event-stream")

    async def token_stream():
        chunks: list[str] = []
        try:
            async for chunk in chat_with_ai_stream(message, user_id=user_id, db=db):
                chunks.append(chunk)
                yield f"data: {json.dumps({'type': 'token', 'content': chunk})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'detail': str(e)})}\n\n"
            yield "data: [DONE]\n\n"
            return

        full_response = "".join(chunks)
        try:
            async with AsyncSessionLocal() as save_db:
                save_db.add(ChatMessage(user_id=user_id, message=message, response=full_response))
                await save_db.commit()
        except Exception:
            pass  # history save failure is non-fatal

        yield "data: [DONE]\n\n"

    return StreamingResponse(token_stream(), media_type="text/event-stream")


@router.get("/history", response_model=List[ChatHistoryResponse])
async def get_chat_history(
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.user_id == current_user.id)
        .order_by(ChatMessage.timestamp.desc())
        .limit(limit)
    )
    messages = result.scalars().all()
    return list(reversed(messages))
