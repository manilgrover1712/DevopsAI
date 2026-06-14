import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const button = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-dark-950 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
  {
    variants: {
      variant: {
        primary:
          "bg-gradient-to-r from-primary-600 to-primary-500 text-white shadow-lg shadow-primary-600/25 hover:shadow-primary-500/40 hover:from-primary-500 hover:to-primary-400",
        secondary:
          "bg-dark-800/80 text-dark-100 border border-dark-700/60 hover:bg-dark-700 hover:border-dark-600",
        ghost: "text-dark-200 hover:text-white hover:bg-dark-800/60",
        outline:
          "border border-dark-600/70 text-dark-100 hover:border-primary-500/50 hover:text-white",
      },
      size: {
        sm: "h-9 px-4 text-sm",
        md: "h-11 px-5 text-sm",
        lg: "h-12 px-6 text-[15px]",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = VariantProps<typeof button> & {
  className?: string;
  children: React.ReactNode;
} & (
    | ({ href: string } & React.ComponentPropsWithoutRef<typeof Link>)
    | ({ href?: undefined } & React.ButtonHTMLAttributes<HTMLButtonElement>)
  );

export function Button({ variant, size, className, children, ...props }: ButtonProps) {
  const classes = cn(button({ variant, size }), className);

  if (props.href !== undefined) {
    const { href, ...rest } = props as { href: string } & React.ComponentPropsWithoutRef<typeof Link>;
    const isExternal = href.startsWith("http");
    if (isExternal) {
      return (
        <a href={href} className={classes} target="_blank" rel="noreferrer noopener">
          {children}
        </a>
      );
    }
    return (
      <Link href={href} className={classes} {...rest}>
        {children}
      </Link>
    );
  }

  const { href: _ignored, ...rest } = props as React.ButtonHTMLAttributes<HTMLButtonElement> & {
    href?: undefined;
  };
  return (
    <button className={classes} {...rest}>
      {children}
    </button>
  );
}
