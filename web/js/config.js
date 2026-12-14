/* Website settings. Edit this file to change the data source or how places are shown.

   SAFE TO PUBLISH: the Supabase key below is the publishable (anon) key. The database
   policies allow it to READ only. Never put a service-role or secret key in any file in web/.

   ADDING A PLACE (for example a province):
   1. Add its monthly rows to the Supabase table rice_historical_prices (location = the place name).
   2. Re-run scripts/prepare_data.py and scripts/export_web_data.py, then redeploy.
   3. Optional: add an entry to LOCATIONS below for a nicer label, note or colour.
   Any place found in the data appears automatically, so no other code needs to change. */
window.CONFIG = {
    // EmailJS: feedback emails in the RICECAST-PH design. Public by design (can only send to our inbox).
    EMAILJS_SERVICE_ID: "service_y3ax9as",
    EMAILJS_TEMPLATE_ID: "template_14qsdbe",
    EMAILJS_PUBLIC_KEY: "IrUuAAgDSmLYvA0II",
// Web3Forms access key: Send Feedback emails messages to the team. Public by design (it can only send to our inbox).
  FEEDBACK_ACCESS_KEY: "3ceaeecb-62c6-471f-980e-ebfdbbab39a6",
  SUPABASE_URL: "https://kkjmqohowtkovwimezoj.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_lLqGxhrdpt7MUVM3dPngpw_Ib3mMKA1",

  // The national reference. Gaps ("compared with the Philippines") are measured against this place.
  REFERENCE_LOCATION: "Philippines",

  // Places selected on first visit. The first one is the headline place on the Dashboard.
  DEFAULT_SELECTION: ["Philippines"],

  // Optional display settings. The key must equal the location name used in the data.
  LOCATIONS: {
    "Philippines": { label: "Philippines", note: "National average", color: "#1F6B35" },
      "Cebu": { label: "Cebu", note: "Province", color: "#D99A00" },
      "Bohol": { label: "Bohol", note: "Province", color: "#C0392B" }
  },

  // Colours for places that are not listed above (assigned in order).
  PALETTE: ["#2F6DB5", "#8E44AD", "#C0392B", "#16A085", "#D35400", "#7F8C8D"]
};
