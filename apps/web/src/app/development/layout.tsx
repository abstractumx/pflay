import DevStatusBar from "@/components/dev/DevStatusBar";

// Development (SEC-07): every page of the sector carries the development status bar on top.
export default function DevelopmentLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <DevStatusBar />
      {children}
    </>
  );
}
