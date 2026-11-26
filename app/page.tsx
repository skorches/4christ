import CareApp from "./care-app";
import { careIdentity } from "./care-access";
export const dynamic = "force-dynamic";
export default async function Home() {
  const { user, isAdviser, isAdmin } = await careIdentity();
  return <CareApp signedIn={!!user} isAdviser={isAdviser} isAdmin={isAdmin} />;
}
