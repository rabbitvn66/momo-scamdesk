import { NightScene } from "@/components/brand/NightScene";

export function RoleHero({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <header className="mori-dark mori-scene-backdrop mori-role-hero min-w-0 rounded-2xl bg-plum-900 px-5 py-8 text-white sm:px-8 sm:py-10">
    <NightScene/>
    <div className="mori-readable-copy relative z-10 min-w-0">
      <p className="text-sm font-medium text-primary-100">{eyebrow}</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-primary-50">{description}</p>
    </div>
  </header>;
}
