import { SecurityModuleNav } from "@/components/analyst/SecurityModuleNav";

export default function SecurityLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pt-5 md:px-6"><SecurityModuleNav /></div>
      {children}
    </>
  );
}
