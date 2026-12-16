import Link from "next/link";
import Image from "next/image";

/** Logo oficial do The Club (public/brand/the-club-logo.png, 2400×936, versão ampliada e limpa) */
export function Logo({ small, href = "/" }: { small?: boolean; href?: string }) {
  const h = small ? 30 : 40;
  return (
    <Link href={href} className="logo-natal flex items-center" aria-label="The Club">
      <Image src="/brand/the-club-logo-600.png" alt="The Club" width={Math.round(h * 2.56)} height={h} priority className="drop-shadow-[0_3px_0_rgba(0,0,0,.6)]" />
    </Link>
  );
}

export function LogoHero({ className = "" }: { className?: string }) {
  return <Image src="/brand/the-club-logo.png" alt="The Club" width={2400} height={936} sizes="(max-width: 640px) 100vw, 560px" priority className={`h-auto w-full max-w-[560px] drop-shadow-[0_8px_0_rgba(0,0,0,.45)] ${className}`} />;
}
