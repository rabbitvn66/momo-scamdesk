import { NightScenePanel } from "@/components/brand/NightScene";

export function RoleHero({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <header className="mori-dark flex min-w-0 items-center gap-6 rounded-2xl bg-plum-900 px-5 py-8 text-white sm:px-8 sm:py-10">
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium text-primary-100">{eyebrow}</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-primary-50">{description}</p>
    </div>
    <NightScenePanel className="mori-role-art hidden lg:block"/>
  </header>;
}
