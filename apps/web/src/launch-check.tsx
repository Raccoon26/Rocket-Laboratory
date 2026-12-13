import { useProductScreen } from "./product-screen";
import { createRoot } from "react-dom/client";
import { LaunchReview } from "./launch-review";
import { useSiteLocale } from "./site-language";
import { useVehicleHistory } from "./use-vehicle-history";
import { ProjectProvider } from "./project-context";
import { fragmentParams } from "./local-address";

function StandaloneLaunch() {
  const { locale, choose } = useSiteLocale("launchTitle");
  const journal = useVehicleHistory();
  const screen = useProductScreen();
  return <LaunchReview locale={locale} choose={choose} journal={journal} productScreen={screen} startInDesigner={screen === "spaceport" || fragmentParams().has("spaceport")} />;
}

createRoot(document.getElementById("launch-review")!).render(<ProjectProvider><StandaloneLaunch /></ProjectProvider>);
