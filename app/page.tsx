import Landing from "@/app/(root)/components/Landing";

// Render per request so the carousel order reshuffles on every visit; the R2
// listings themselves are cached (see Landing), so no R2 round trip happens
// per view.
export const dynamic = "force-dynamic";

const Home = async ({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) => {
  const { view } = await searchParams;
  return <Landing view={view} />;
};

export default Home;
