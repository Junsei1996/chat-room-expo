import { useTranslation } from "react-i18next";

import { InfoScreen } from "@/components/ui/InfoScreen";
import { useAppMeta } from "@/context/meta-context";
import { legalUrl } from "@/services/api";

export default function HelpScreen() {
  const { t } = useTranslation();
  const { meta } = useAppMeta();
  const aiOn = meta.features.aiTranslate || meta.features.aiExplain || meta.features.aiCorrect;

  return (
    <InfoScreen
      title={t("help.title")}
      subtitle={t("help.subtitle")}
      linkLabel={t("help.link")}
      url={legalUrl("support")}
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
        ...(aiOn
          ? [
              {
                icon: "sparkles-outline" as const,
                color: "#8B5CF6",
                title: t("help.aiTitle"),
                body: t("help.aiBody"),
              },
            ]
          : []),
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
