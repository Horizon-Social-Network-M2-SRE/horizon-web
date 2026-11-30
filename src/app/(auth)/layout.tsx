import { SkyHeader } from "@/components/brand/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-navy-50">
      <div className="bg-navy">
        <SkyHeader />
      </div>
      {children}
    </div>
  );
}
