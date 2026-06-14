import pytest

from app.services.tool_router import propose_action


def test_scale_intent():
    action = propose_action("Scale api to 3 replicas in namespace prod")
    assert action is not None
    assert action.type == "k8s_scale_deployment"
    assert action.namespace == "prod"
    assert action.params == {"deployment_name": "api", "replicas": 3}


def test_scale_intent_with_deployment_keyword():
    action = propose_action("scale deployment auth-service to 5 replicas")
    assert action.type == "k8s_scale_deployment"
    assert action.params["deployment_name"] == "auth-service"
    assert action.params["replicas"] == 5


def test_restart_intent_variants():
    for msg in ("rollout restart deployment api", "restart checkout"):
        action = propose_action(msg)
        assert action is not None
        assert action.type == "k8s_restart_deployment"


def test_pod_logs_intent():
    action = propose_action("get logs for pod web-123")
    assert action.type == "k8s_get_pod_logs"
    assert action.params["pod_name"] == "web-123"


def test_unhealthy_pods_intent():
    action = propose_action("show unhealthy pods")
    assert action.type == "k8s_list_unhealthy_pods"


@pytest.mark.parametrize("msg", ["what is kubernetes?", "explain deployments", ""])
def test_non_actionable_messages_return_none(msg):
    assert propose_action(msg) is None
