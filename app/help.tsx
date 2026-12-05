import { InfoScreen } from "@/components/ui/InfoScreen";

const helpUrl = "https://www.helpscout.com/helpu/";

export default function HelpScreen() {
  return (
    <InfoScreen
      title="Help"
      subtitle="Quick answers for getting around ChatFlow."
      linkLabel="Open the help center"
      url={helpUrl}
      items={[
        {
          icon: "keypad-outline",
          color: "#FF5A36",
          title: "Joining with a code",
          body: "Tap the keypad on the Rooms screen and enter the code the room creator shared. Codes aren't case-sensitive.",
        },
        {
          icon: "add-circle-outline",
          color: "#10B981",
          title: "Starting a room",
          body: "Open the Create tab, give your room a name, pick a category, and share its code once it's live.",
        },
        {
          icon: "image-outline",
          color: "#3B82F6",
          title: "Sending photos",
          body: "In a room, tap the photo button next to the message field. Allow photo access when asked.",
        },
        {
          icon: "wifi-outline",
          color: "#F59E0B",
          title: "Messages not arriving?",
          body: "Make sure you're online. ChatFlow reconnects automatically when your connection comes back.",
        },
      ]}
    />
  );
}
