// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import { cva, VariantProps } from "class-variance-authority";
import React from "react";
import { Link } from "react-router-dom";

export type InlineLinkProps = VariantProps<typeof linkVariants>;

interface Props
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">,
    InlineLinkProps {
  href: string;
  children: React.ReactNode;
  className?: string;
  target?: "_blank" | "_self" | "_parent" | "_top";
}

interface InlineButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    InlineLinkProps {
  children: React.ReactNode;
  className?: string;
  target?: "_blank" | "_self" | "_parent" | "_top";
}

export const linkVariants = cva(
  "underline-offset-4 items-center transition-all duration-200 inline-flex texts-inherit gap-1",
  {
    variants: {
      variant: {
        default: "text-netbird hover:underline font-normal",
        faded: "text-nb-gray-400 hover:text-nb-gray-300 hover:underline",
        white: "text-nb-gray-100 hover:text-nb-gray-100 dark:hover:text-white hover:underline",
        dashed:
          "text-nb-gray-100/90 underline font-normal decoration-dashed hover:text-nb-gray-100 dark:hover:text-white",
      },
    },
  },
);

export default function InlineLink({
  variant = "default",
  href,
  ...props
}: Props) {
  const className = cn(props.className, linkVariants({ variant }));
  if (/^[a-z][a-z\d+.-]*:/i.test(href)) {
    return (
      <a
        {...props}
        href={href}
        rel={props.target === "_blank" ? "noopener noreferrer" : props.rel}
        className={className}
      >
        {props.children}
      </a>
    );
  }
  return (
    <Link {...props} to={href} className={className}>
      {props.children}
    </Link>
  );
}

export function InlineButtonLink({
  variant = "default",
  ...props
}: InlineButtonProps) {
  return (
    <button
      {...props}
      className={cn(props.className, linkVariants({ variant }))}
    >
      {props.children}
    </button>
  );
}
