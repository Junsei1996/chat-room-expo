import { useTranslation } from "react-i18next";

import { InfoScreen } from "@/components/ui/InfoScreen";

const helpUrl = "https://www.helpscout.com/helpu/";

export default function HelpScreen() {
  const { t } = useTranslation();

  return (
    <InfoScreen
      title={t("help.title")}
      subtitle={t("help.subtitle")}
      linkLabel={t("help.link")}
      url={helpUrl}
      items={[
        {
          icon: "keypad-outline",
          color: "#FF5A36",
          title: t("help.joinTitle"),
          body: t("help.joinBody"),
        },
        {
          icon: "add-circle-outline",
          color: "#10B981",
          title: t("help.startTitle"),
          body: t("help.startBody"),
        },
        {
          icon: "image-outline",
          color: "#3B82F6",
          title: t("help.photosTitle"),
          body: t("help.photosBody"),
        },
        {
          icon: "ban-outline",
          color: "#E5484D",
          title: t("help.blockedTitle"),
          body: t("help.blockedBody"),
        },
        {
          icon: "wifi-outline",
          color: "#F59E0B",
          title: t("help.offlineTitle"),
          body: t("help.offlineBody"),
        },
      ]}
    />
  );
}
