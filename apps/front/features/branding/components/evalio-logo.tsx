import Image from "next/image";

type EvalioLogoProps = {
  size?: number;
  className?: string;
  priority?: boolean;
};

export function EvalioLogo({
  size = 40,
  className,
  priority = false,
}: EvalioLogoProps) {
  return (
    <Image
      src="/evalio-logo.png"
      alt="Evalio"
      width={size}
      height={size}
      priority={priority}
      className={className}
    />
  );
}
