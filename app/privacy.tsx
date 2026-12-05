import { useTranslation } from "react-i18next";

import { InfoScreen } from "@/components/ui/InfoScreen";

const privacyUrl = "https://www.freeprivacypolicy.com/blog/privacy-policy-template/";

export default function PrivacyScreen() {
  const { t } = useTranslation();

  return (
    <InfoScreen
      title={t("privacy.title")}
      subtitle={t("privacy.subtitle")}
      linkLabel={t("privacy.link")}
      url={privacyUrl}
      items={[
        {
          icon: "key-outline",
          color: "#10B981",
          title: t("privacy.signInTitle"),
          body: t("privacy.signInBody"),
        },
        {
          icon: "people-outline",
          color: "#8B5CF6",
          title: t("privacy.noDmTitle"),
          body: t("privacy.noDmBody"),
        },
        {
          icon: "sparkles-outline",
          color: "#F59E0B",
          title: t("privacy.aiTitle"),
          body: t("privacy.aiBody"),
        },
        {
          icon: "server-outline",
          color: "#3B82F6",
          title: t("privacy.minimalTitle"),
          body: t("privacy.minimalBody"),
        },
      ]}
    />
  );
}
