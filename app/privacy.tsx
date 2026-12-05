import { InfoScreen } from "@/components/ui/InfoScreen";

const privacyUrl = "https://www.freeprivacypolicy.com/blog/privacy-policy-template/";

export default function PrivacyScreen() {
  return (
    <InfoScreen
      title="Privacy"
      subtitle="How ChatFlow handles your account and messages."
      linkLabel="Read the full privacy policy"
      url={privacyUrl}
      items={[
        {
          icon: "key-outline",
          color: "#10B981",
          title: "Secure sign-in",
          body: "Your password is hashed on the server, and every request is authenticated with a signed token.",
        },
        {
          icon: "lock-closed-outline",
          color: "#8B5CF6",
          title: "Private rooms",
          body: "Private rooms are marked with a lock, and people join them with a code you share.",
        },
        {
          icon: "server-outline",
          color: "#3B82F6",
          title: "Only what's needed",
          body: "We store your name, email, and the messages and images you send in rooms. Nothing more.",
        },
      ]}
    />
  );
}
