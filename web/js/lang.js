/* RICECAST-PH dashboard language (English / Filipino).
   The choice is shared with the home page (localStorage "ricecast.lang").
   In Filipino, every text the dashboard shows is translated as it appears on the page:
   exact phrases from DICT first, then the PATTERNS for text that includes numbers or names.
   app.js uses RCLANG.tr() for chart labels and RCLANG.month() for month names. Load before app.js. */
(function () {
    "use strict";

    const KEY = "ricecast.lang";
    let lang = "en";
    try { lang = localStorage.getItem(KEY) === "fil" ? "fil" : "en"; } catch (e) { lang = "en"; }

    const MON = { Jan: "Ene", Feb: "Peb", Mar: "Mar", Apr: "Abr", May: "May", Jun: "Hun", Jul: "Hul", Aug: "Ago", Sep: "Set", Oct: "Okt", Nov: "Nob", Dec: "Dis" };
    const FULL = { January: "Enero", February: "Pebrero", March: "Marso", April: "Abril", May: "Mayo", June: "Hunyo", July: "Hulyo", August: "Agosto", September: "Setyembre", October: "Oktubre", November: "Nobyembre", December: "Disyembre" };

    /* Month names inside any text: "Nov 2026" -> "Nob 2026", "December 2026" -> "Disyembre 2026". */
    function months(s) {
        return s
            .replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/g, (m) => FULL[m])
            .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b(?=\s+\d{4}|\s*[–-])/g, (m) => MON[m]);
    }

    const DICT = {};      // filled below: exact English text -> Filipino
    const PATTERNS = [];  // [RegExp, replacement] for text with numbers or place names

    function tr(text) {
        if (lang !== "fil" || text == null) return text;
        const s = String(text);
        const core = s.trim();
        if (!core) return s;
        let out = Object.prototype.hasOwnProperty.call(DICT, core) ? DICT[core] : null;
        if (out === null) {
            for (const [re, rep] of PATTERNS) {
                if (re.test(core)) { out = core.replace(re, rep); break; }
            }
        }
        if (out === null) out = core;
        out = months(out)
            .replace(/\b(Regular-Milled|Well-Milled|Special) Rice, 1 kg\b/g, "$1 na Bigas, 1 kg")
            .replace(/\bPhilippines\b/g, "Pilipinas");
        return out === core ? s : s.replace(core, out);
    }

    const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE"]);
    const ATTRS = ["placeholder", "aria-label", "title"];

    function translateNode(node) {
        if (node.nodeType === 3) {
            const p = node.parentNode;
            if (p && SKIP.has(p.nodeName)) return;
            const t = tr(node.nodeValue);
            if (t !== node.nodeValue) node.nodeValue = t;
            return;
        }
        if (node.nodeType !== 1 || SKIP.has(node.nodeName)) return;
        ATTRS.forEach((a) => {
            const v = node.getAttribute(a);
            if (v) {
                const t = tr(v);
                if (t !== v) node.setAttribute(a, t);
            }
        });
        node.childNodes.forEach(translateNode);
    }

    function apply(root) {
        if (lang === "fil" && root) translateNode(root);
    }

    function setLang(next) {
        try { localStorage.setItem(KEY, next === "fil" ? "fil" : "en"); } catch (e) { /* storage blocked */ }
        location.reload();
    }

    /* The EN / FIL switch in the top bar, and live translation of everything the page adds later. */
    function start() {
        document.documentElement.lang = lang === "fil" ? "fil" : "en";
        // Language menu: the same button and list as the home page.
        const btn = document.getElementById("langBtn");
        const menu = document.getElementById("langMenu");
        const label = document.getElementById("langLabel");
        if (label) label.textContent = lang === "fil" ? "Filipino" : "English";
        document.querySelectorAll("#langMenu [data-lang]").forEach((b) => {
            b.setAttribute("aria-checked", String(b.dataset.lang === lang));
            b.addEventListener("click", () => {
                if (b.dataset.lang !== lang) setLang(b.dataset.lang);
                else if (menu) { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); }
            });
        });
        if (btn && menu) {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                menu.hidden = !menu.hidden;
                btn.setAttribute("aria-expanded", String(!menu.hidden));
            });
            document.addEventListener("click", (e) => {
                if (!menu.hidden && !menu.contains(e.target)) { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); }
            });
            document.addEventListener("keydown", (e) => {
                if (e.key === "Escape" && !menu.hidden) { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); btn.focus(); }
            });
        }
        if (lang !== "fil") return;
        apply(document.body);
        document.title = tr(document.title);
        new MutationObserver((list) => {
            list.forEach((m) => {
                if (m.type === "characterData") translateNode(m.target);
                else if (m.type === "attributes") translateNode(m.target);
                else m.addedNodes.forEach(translateNode);
            });
        }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
        new MutationObserver(() => {
            const t = tr(document.title);
            if (t !== document.title) document.title = t;
        }).observe(document.querySelector("title"), { childList: true });
    }

    window.RCLANG = {
        get: () => lang,
        tr,
        month: (s) => (lang === "fil" ? months(String(s)) : s),
        apply,
        set: setLang,
        dict: DICT,
        patterns: PATTERNS,
    };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();

    /* ======================= TRANSLATIONS ======================= */
    Object.assign(DICT, {
        // ---- navigation, top bar, sidebar
        "Prices": "Mga Presyo", "Forecast": "Pagtataya", "Dashboard": "Dashboard",
        "Price History": "Kasaysayan ng Presyo", "Price Changes": "Pagbabago ng Presyo",
        "Next 3 Months": "Susunod na 3 Buwan", "Forecast Accuracy": "Katumpakan ng Pagtataya",
        "Help and Support": "Tulong at Suporta", "Help and Glossary": "Tulong at Glosaryo",
        "About RICECAST-PH": "Tungkol sa RICECAST-PH", "Privacy and Terms": "Privacy at Mga Tuntunin",
        "Back to Overview": "Bumalik sa Simula", "Hide Sidebar": "Itago ang Sidebar", "Show sidebar": "Ipakita ang sidebar",
        "Sidebar": "Sidebar", "Dashboard pages": "Mga pahina ng dashboard", "Breadcrumb": "Breadcrumb",
        "RICECAST-PH overview": "Simula ng RICECAST-PH", "Skip to Content": "Lumaktaw sa Nilalaman",
        "Last Month's Price": "Presyo Noong Nakaraang Buwan", "Last Month's Price + Usual Change": "Presyo Noong Nakaraang Buwan + Karaniwang Pagbabago",
        "Recent Trend": "Kamakailang Takbo", "Linear Regression": "Linear Regression",
        "Simple rule": "Simpleng tuntunin", "Machine learning": "Machine learning", "Simple Rules": "Mga Simpleng Tuntunin", "Machine Learning": "Machine Learning",
        "Guess = the latest price": "Hula = ang pinakabagong presyo",
        "Guess = latest price + the average monthly change since 2018": "Hula = pinakabagong presyo + ang average na buwanang pagbabago mula 2018",
        "Guess = the price in the same month one year earlier": "Hula = ang presyo sa parehong buwan noong isang taon",
        "Guess = recent prices, weighted most on the latest months, following their direction": "Hula = mga kamakailang presyo, pinakamabigat ang pinakabagong buwan, sinusundan ang direksyon nila",
        "Guess = latest price + the change from one straight-line formula": "Hula = pinakabagong presyo + ang pagbabago mula sa isang tuwid na pormula",
        "Guess = latest price + the average change from 300 decision trees": "Hula = pinakabagong presyo + ang average na pagbabago mula sa 300 decision tree",
        "The simplest guess: next month costs the same as this month. It is the benchmark, so any other method must beat it to be used.": "Ang pinakasimpleng hula: kapareho ng presyo ngayong buwan ang presyo sa susunod na buwan. Ito ang batayan, kaya kailangang talunin ito ng ibang pamamaraan para magamit.",
        "Starts from the latest price and adds the usual monthly change, which is the average change from January 2018 to now.": "Nagsisimula sa pinakabagong presyo at idinadagdag ang karaniwang buwanang pagbabago, ang average na pagbabago mula Enero 2018 hanggang ngayon.",
        "Copies the price from the same month a year earlier. It only works well when prices repeat every year.": "Kinokopya ang presyo sa parehong buwan noong isang taon. Mabisa lamang ito kung umuulit ang presyo bawat taon.",
        "Blends recent prices, giving the newest months the most weight, and follows their direction while slowly easing it.": "Pinaghahalo ang mga kamakailang presyo, pinakamabigat ang pinakabagong buwan, at sinusundan ang direksyon nito habang unti-unting pinahihina.",
        "Learns one straight-line formula from past months that links recent price changes and the time of year to next month's change.": "Natututo ng isang tuwid na pormula mula sa mga nakaraang buwan na nag-uugnay sa kamakailang pagbabago ng presyo at panahon ng taon sa pagbabago sa susunod na buwan.",
        "Uses 300 decision trees. Each tree is a list of yes-or-no questions about recent price changes and the time of year, learned from past months. Each tree guesses next month's change, and the forest takes the average of the 300 guesses.": "Gumagamit ng 300 decision tree. Ang bawat tree ay listahan ng mga tanong na oo-o-hindi tungkol sa kamakailang pagbabago ng presyo at panahon ng taon, na natutunan mula sa mga nakaraang buwan. Hinuhulaan ng bawat tree ang pagbabago sa susunod na buwan, at kinukuha ng forest ang average ng 300 hula.",
        "method used": "pamamaraang ginamit", "Shorter is better": "Mas maikli, mas mabuti", "RMSE vs Last Month's Price": "RMSE kumpara sa Presyo Noong Nakaraang Buwan",
        "A method is used only if it beats repeating last month's price. Past accuracy does not guarantee future accuracy.": "Ginagamit lamang ang isang pamamaraan kung mas mahusay ito kaysa sa pag-uulit ng presyo noong nakaraang buwan. Hindi garantiya ang nakaraang katumpakan sa susunod.",
        "Glossary: what the words on this website mean": "Glosaryo: ang kahulugan ng mga salita sa website na ito",
        "What do the colours mean?": "Ano ang ibig sabihin ng mga kulay?",
        "Green numbers are actual prices and purple numbers are estimates. Red ▲ means the price went up; blue ▼ means it went down.": "Ang berdeng numero ay aktwal na presyo at ang lila ay pagtataya. Ang pulang ▲ ay pagtaas ng presyo; ang asul na ▼ ay pagbaba.",
        "How do I save or print the numbers?": "Paano ko ise-save o ipi-print ang mga numero?",
        "Use Download CSV for a spreadsheet, or Print Report for a paper or PDF copy. On Price History, View Full Records lists every month and can be printed.": "Gamitin ang I-download ang CSV para sa spreadsheet, o I-print ang Ulat para sa papel o PDF na kopya. Sa Kasaysayan ng Presyo, nakalista ang bawat buwan sa Tingnan ang Buong Tala at maaari itong i-print.",
        "Last month's price (benchmark)": "Presyo noong nakaraang buwan (batayan)",
        "Send Feedback": "Magpadala ng Feedback", "Still need help?": "Kailangan pa ng tulong?",
        "Report a wrong number, a page that does not work, or share an idea.": "Iulat ang maling numero, pahinang hindi gumagana, o magbahagi ng ideya.",
        "Tell us about a wrong number, a page that does not work, or an idea. We read every message.": "Sabihin sa amin ang maling numero, pahinang hindi gumagana, o isang ideya. Binabasa namin ang bawat mensahe.",
        "Question": "Tanong", "Your email (optional)": "Iyong email (hindi kailangan)", "Only if you want a reply": "Kung gusto mo lang ng sagot",
        "Your message is sent to the RICECAST-PH team by email through Web3Forms. Do not include passwords or other private information.": "Ipapadala ang iyong mensahe sa RICECAST-PH sa pamamagitan ng email gamit ang Web3Forms. Huwag isama ang password o ibang pribadong impormasyon.",
        "Sending…": "Ipinapadala…", "Thank you! Your feedback was sent.": "Salamat! Naipadala na ang iyong feedback.",
        "Sorry, your feedback could not be sent. Check your internet connection and try again.": "Paumanhin, hindi naipadala ang iyong feedback. Suriin ang iyong internet at subukang muli.",
        "Please check your email address, or leave it empty.": "Pakisuri ang iyong email, o iwanang blangko.",
        "No matches. Try another word, or send us your question on the Send Feedback page.": "Walang tugma. Subukan ang ibang salita, o ipadala ang iyong tanong sa pahinang Magpadala ng Feedback.",
        "The Send Feedback form sends your message to the RICECAST-PH team by email through a form service (EmailJS or Web3Forms). We receive the topic, your message, the page you were on, and your email address only if you type it. We use feedback only to fix and improve the website, and do not share it.": "Ipinapadala ng form na Magpadala ng Feedback ang iyong mensahe sa RICECAST-PH sa pamamagitan ng email gamit ang isang serbisyo ng form (EmailJS o Web3Forms). Natatanggap namin ang paksa, ang iyong mensahe, ang pahinang kinaroroonan mo, at ang iyong email kung itinype mo lamang ito. Ginagamit lamang namin ang feedback para ayusin at pagbutihin ang website, at hindi namin ito ibinabahagi.",
        "Compare Kinds of Rice": "Ihambing ang mga Uri ng Bigas", "Kind of Rice": "Uri ng Bigas", "Base": "Batayan", "Loading…": "Naglo-load…",
        "Places to compare": "Mga lugar na ihahambing", "Kinds of rice to compare": "Mga uri ng bigas na ihahambing",
        "Two places are shown side by side with the same price scale.": "Magkatabi ang dalawang lugar at pareho ang sukat ng presyo.",
        "Three places are shown side by side with the same price scale.": "Magkakatabi ang tatlong lugar at pareho ang sukat ng presyo.",
        "Choose up to 2 more places to compare, and 1 to 3 kinds of rice.": "Pumili ng hanggang 2 pang lugar na ihahambing, at 1 hanggang 3 uri ng bigas.",
        "Places (up to 3)": "Mga Lugar (hanggang 3)",
        "Last month's price": "Presyo noong nakaraang buwan", "Last month's price + the usual change": "Presyo noong nakaraang buwan + karaniwang pagbabago",
        "Same month last year": "Parehong buwan noong nakaraang taon", "Statistical": "Estadistikal", "Statistical Model": "Estadistikal na Modelo",
        "RMSE vs Naive": "RMSE kumpara sa Naive",
        "Fixed formulas. Nothing is learned from the data.": "Mga takdang pormula. Walang natututunan mula sa datos.",
        "A formula whose settings are fitted to past prices, so it adjusts to the data without machine learning.": "Isang pormula na ang mga setting ay iniaangkop sa mga nakaraang presyo, kaya umaayon ito sa datos kahit walang machine learning.",
        "Learns patterns from past months and uses them to estimate the next change.": "Natututo ng mga pattern mula sa mga nakaraang buwan at ginagamit ang mga ito para tantiyahin ang susunod na pagbabago.",
        "The estimate is not always in the middle of the range, because past misses were not the same size on both sides.": "Hindi laging nasa gitna ng saklaw ang pagtataya, dahil hindi magkasinlaki ang mga nakaraang mintis sa magkabilang panig.", "Places to compare": "Mga lugar na ihahambing", "Up to 3 places": "Hanggang 3 lugar",
        "Choose up to 2 places and 1 to 3 kinds of rice.": "Pumili ng hanggang 2 lugar at 1 hanggang 3 uri ng bigas.",
        "The kinds of rice could not be loaded for this chart.": "Hindi ma-load ang mga uri ng bigas para sa tsart na ito.",
        "Monthly prices for the chosen date range with the estimates and their likely range": "Buwanang presyo sa napiling saklaw ng petsa kasama ang mga pagtataya at ang malamang na saklaw nito",
        "Search (Ctrl + K)": "Maghanap (Ctrl + K)", "Search": "Maghanap", "Search results": "Mga resulta",
        "Search pages, places, kinds of rice, help…": "Maghanap ng pahina, lugar, uri ng bigas, tulong…",
        "↑ ↓ to move · Enter to open · Ctrl + K to search from anywhere": "↑ ↓ para gumalaw · Enter para buksan · Ctrl + K para maghanap kahit saan",
        "Pages": "Mga Pahina", "Actions": "Mga Gawain", "Kinds of Rice": "Mga Uri ng Bigas", "Questions": "Mga Tanong",
        "Latest prices, estimate and chart": "Pinakabagong presyo, pagtataya at tsart",
        "Past prices, yearly records, highest, lowest, average": "Nakaraang presyo, tala bawat taon, pinakamataas, pinakamababa, average",
        "Price changes by year or by month": "Pagbabago ng presyo bawat taon o bawat buwan",
        "Forecast for the next 3 months and likely range": "Pagtataya para sa susunod na 3 buwan at malamang na saklaw",
        "How accurate the forecasts were, methods, Random Forest": "Gaano katumpak ang mga pagtataya, mga pamamaraan, Random Forest",
        "What RICECAST-PH is and where the data comes from": "Ano ang RICECAST-PH at saan galing ang datos",
        "Questions, glossary and the guided tour": "Mga tanong, glosaryo at ang gabay",
        "Privacy, terms and accessibility": "Privacy, mga tuntunin at accessibility",
        "Report a problem or share an idea": "Mag-ulat ng problema o magbahagi ng ideya",
        "Guided tour of the dashboard": "Gabay sa dashboard", "Every month in the date range, printable": "Bawat buwan sa saklaw ng petsa, maaaring i-print",
        "Prices for the date range as a spreadsheet file": "Mga presyo sa saklaw ng petsa bilang spreadsheet",
        "Dashboard chart with its own place and kind buttons": "Tsart sa dashboard na may sariling button ng lugar at uri",
        "Show prices for this place": "Ipakita ang presyo sa lugar na ito", "Show this kind of rice": "Ipakita ang uri ng bigas na ito",
        "National average": "Pambansang average", "Province": "Lalawigan",
        "Feedback Sent": "Naipadala ang Feedback", "Thank you! Your feedback was sent to the RICECAST-PH team.": "Salamat! Naipadala na ang iyong feedback sa RICECAST-PH.", "OK": "OK", "Close": "Isara",
        "Compare with": "Ihambing sa", "Choose place": "Pumili ng lugar",
        "Choose a second place to compare, and 1 to 3 kinds of rice.": "Pumili ng ikalawang lugar na ihahambing, at 1 hanggang 3 uri ng bigas.",
        "Your message is sent to the RICECAST-PH team by email. Do not include passwords or other private information.": "Ipapadala ang iyong mensahe sa RICECAST-PH sa pamamagitan ng email. Huwag isama ang password o ibang pribadong impormasyon.",
        "Language": "Wika", "Choose language": "Pumili ng wika", "English": "English", "Filipino": "Filipino", "About": "Tungkol", "Search locations": "Maghanap ng lugar", "Location": "Lugar", "Commodity": "Uri ng bigas",
        "Compare": "Ihambing", "Compare Locations": "Ihambing ang mga Lugar", "Compare locations": "Ihambing ang mga lugar",
        "Add up to 2 more places to the current location. The chart and the gap column show every place listed below.": "Magdagdag ng hanggang 2 pang lugar sa kasalukuyang lugar. Makikita sa tsart at sa talaan ang bawat lugar na nakalista sa ibaba.",
        "Current Location": "Kasalukuyang Lugar", "Compare Against": "Ihambing Sa", "Add a Place…": "Magdagdag ng Lugar…",
        "Up to 3 Places": "Hanggang 3 Lugar", "No More Places": "Wala Nang Ibang Lugar",
        "Shown on the Chart": "Nasa Tsart", "Selected places": "Mga napiling lugar", "Choose a place…": "Pumili ng lugar…",
        "Choose date range": "Pumili ng saklaw ng petsa", "Date range": "Saklaw ng petsa", "From": "Mula", "To": "Hanggang",
        "Year": "Taon", "Month": "Buwan", "From year": "Mula sa taon", "From month": "Mula sa buwan", "To year": "Hanggang sa taon", "To month": "Hanggang sa buwan",
        "All dates": "Lahat ng petsa", "Loading dates…": "Kinukuha ang mga petsa…", "Dates unavailable": "Walang makuhang petsa",
        "Live Data": "Live na datos", "Saved copy": "Naka-save na kopya", "Unavailable": "Hindi makuha",
        "PSA data to": "Datos ng PSA hanggang", "· Saved copy": "· Naka-save na kopya", "· Live": "· Live",
        // ---- common words and tags
        "Actual": "Aktwal", "Estimate": "Pagtataya", "Trend": "Takbo", "Used": "Ginamit", "Selected": "Napili",
        "Complete": "Buo", "Partial year": "Hindi buong taon", "(partial)": "(hindi buo)",
        "Increasing": "Tumataas", "Decreasing": "Bumababa", "Relatively Stable": "Halos Hindi Nagbabago",
        "Not Available": "Wala Pa", "What does this mean?": "Ano ang ibig sabihin nito?",
        "Highest": "Pinakamataas", "Lowest": "Pinakamababa", "Average": "Average", "Price": "Presyo",
        "Place": "Lugar", "Places": "Mga Lugar", "Period": "Panahon", "Method": "Pamamaraan", "Method used": "Pamamaraang ginamit",
        "Download CSV": "I-download ang CSV", "Print Report": "I-print ang Ulat", "Print": "I-print",
        "Next": "Susunod", "Back": "Bumalik", "Got It": "Sige, Naintindihan Ko", "Skip Tour": "Laktawan", "Not Now": "Hindi Muna", "Start Tour": "Simulan ang Gabay",
        "Welcome": "Maligayang Pagdating", "Welcome to RICECAST-PH": "Maligayang Pagdating sa RICECAST-PH",
        "See official rice prices and short estimates in one place. Take a one-minute tour of the dashboard?": "Tingnan ang opisyal na presyo ng bigas at maikling pagtataya sa iisang lugar. Gusto mo bang makita ang isang minutong gabay sa dashboard?",
        "Charts did not load.": "Hindi na-load ang mga tsart.", "Check your internet connection and refresh the page.": "Suriin ang iyong internet at i-refresh ang pahina.",
        "Saved copy in use.": "Ginagamit ang naka-save na kopya.",
        "Data could not be loaded.": "Hindi ma-load ang datos.", "This kind of rice could not be loaded.": "Hindi ma-load ang uri ng bigas na ito.",
        "No records in this date range.": "Walang tala sa saklaw ng petsang ito.",
        // ---- tour
        "Choose a place": "Pumili ng lugar",
        "Start with the Philippines (national average) or pick another place. Every card, chart and table follows this choice.": "Magsimula sa Pilipinas (pambansang average) o pumili ng ibang lugar. Sumusunod dito ang bawat card, tsart at talaan.",
        "Choose the kind of rice": "Piliin ang uri ng bigas",
        "Switch between Regular-Milled, Well-Milled and Special Rice.": "Lumipat sa Regular-Milled, Well-Milled at Special na bigas.",
        "Set the dates": "Itakda ang mga petsa",
        "Pick a start and end month. Charts and records show only this period.": "Pumili ng simula at huling buwan. Ang panahong ito lamang ang ipapakita ng mga tsart at tala.",
        "Compare Places": "Ihambing ang mga Lugar",
        "Add up to 2 more places to see their lines on the chart and the price gaps between them.": "Magdagdag ng hanggang 2 pang lugar para makita ang kanilang mga linya sa tsart at ang agwat ng presyo nila.",
        "Read the cards": "Basahin ang mga card",
        "Green cards are actual PSA prices. Purple cards are estimates. Press the small \"i\" for a short explanation.": "Ang berdeng card ay aktwal na presyo ng PSA. Ang lilang card ay pagtataya. Pindutin ang maliit na \"i\" para sa maikling paliwanag.",
        "Read the chart": "Basahin ang tsart",
        "The solid line is the actual price. The purple dashed part is the estimate. Point at the chart to see any month.": "Ang buong linya ay ang aktwal na presyo. Ang lilang putol-putol na bahagi ay ang pagtataya. Ituro ang tsart para makita ang anumang buwan.",
        "Need help later?": "Kailangan ng tulong mamaya?",
        "Open Help and Support to replay this tour, read the glossary or send feedback.": "Buksan ang Tulong at Suporta para ulitin ang gabay, basahin ang glosaryo o magpadala ng feedback.",
        // ---- dashboard
        "Latest Prices": "Pinakabagong Presyo", "Latest Prices Side by Side": "Pinakabagong Presyo nang Magkatabi",
        "Price History and Forecast": "Kasaysayan ng Presyo at Pagtataya",
        "Latest Month": "Pinakabagong Buwan", "Latest Price": "Pinakabagong Presyo", "Month Change": "Pagbabago sa Buwan",
        "Year-to-Year": "Kumpara Noong Nakaraang Taon", "Three-Month Trend": "Takbo sa 3 Buwan", "Next-Month Estimate": "Pagtataya sa Susunod na Buwan",
        "Price Difference": "Agwat ng Presyo", "Last Three Months": "Huling Tatlong Buwan", "over three months": "sa loob ng tatlong buwan",
        "compared with three months earlier": "kumpara noong tatlong buwan ang nakalipas", "Needs 13 months of data.": "Kailangan ng 13 buwang datos.",
        "The newest PSA monthly average price for this place and kind of rice. It is not a live store price.": "Ang pinakabagong buwanang average na presyo ng PSA para sa lugar at uri ng bigas na ito. Hindi ito live na presyo sa tindahan.",
        "Made by the method that did best in testing. Likely range: there is about an 8 in 10 chance the real price lands between these two amounts.": "Gawa ng pamamaraang pinakamahusay sa pagsubok. Malamang na saklaw: mga 8 sa 10 ang tsansa na nasa pagitan ng dalawang halagang ito ang totoong presyo.",
        "Increasing or Decreasing means the price moved more than 1% over three months. Otherwise it is Relatively Stable.": "Ang Tumataas o Bumababa ay nangangahulugang gumalaw ang presyo nang higit 1% sa loob ng tatlong buwan. Kung hindi, Halos Hindi Nagbabago.",
        "Increasing or Decreasing means the price moved more than 1% over the last three months. Otherwise it is Relatively Stable.": "Ang Tumataas o Bumababa ay nangangahulugang gumalaw ang presyo nang higit 1% sa huling tatlong buwan. Kung hindi, Halos Hindi Nagbabago.",
        "The change from the same month one year earlier.": "Ang pagbabago mula sa parehong buwan noong isang taon.",
        "Line chart of monthly rice prices for the selected places, with the next-month estimate": "Line chart ng buwanang presyo ng bigas sa mga napiling lugar, kasama ang pagtataya sa susunod na buwan",
        // ---- price history
        "Price Chart": "Tsart ng Presyo", "Price Records": "Mga Tala ng Presyo", "Select a year to see its monthly prices.": "Pumili ng taon para makita ang buwanang presyo nito.",
        "View Full Records": "Tingnan ang Buong Tala", "Average Price": "Average na Presyo", "Lowest Price": "Pinakamababang Presyo", "Highest Price": "Pinakamataas na Presyo",
        "Months Recorded": "Buwang May Tala", "Data Coverage": "Saklaw ng Datos", "Monthly price records": "Buwanang tala ng presyo", "Year details": "Detalye ng taon",
        "Close year details": "Isara ang detalye ng taon", "Full monthly records": "Buong buwanang tala", "Close full records": "Isara ang buong tala",
        "Month & Year": "Buwan at Taon", "Change from Previous Month": "Pagbabago mula sa Nakaraang Buwan", "Actual Price": "Aktwal na Presyo",
        "Source: Philippine Statistics Authority (PSA) OpenSTAT. A dash (–) means no price was published for that month.": "Pinagmulan: Philippine Statistics Authority (PSA) OpenSTAT. Ang gitling (–) ay nangangahulugang walang inilathalang presyo sa buwang iyon.",
        "Line chart of monthly rice prices for the chosen date range": "Line chart ng buwanang presyo ng bigas sa napiling saklaw ng petsa",
        // ---- price changes
        "Average Price by Year": "Average na Presyo bawat Taon", "Average Price by Month": "Average na Presyo bawat Buwan",
        "By Year": "Bawat Taon", "By Month": "Bawat Buwan", "Show the chart by": "Ipakita ang tsart nang",
        "Bar chart of average yearly prices for the chosen date range": "Bar chart ng average na presyo bawat taon sa napiling saklaw ng petsa",
        "Bar chart of average monthly prices for the chosen date range": "Bar chart ng average na presyo bawat buwan sa napiling saklaw ng petsa",
        "Average PHP per kg": "Average na PHP bawat kg", "per kilo": "bawat kilo", "to": "hanggang", "Likely range (8 in 10 chance)": "Malamang na saklaw (8 sa 10 na tsansa)", "PHP per kg": "PHP bawat kg",
        // ---- next 3 months
        "Price History and Estimates": "Kasaysayan ng Presyo at mga Pagtataya",
        "Last 24 months of prices with the estimates and their likely range": "Presyo sa huling 24 na buwan kasama ang mga pagtataya at ang malamang na saklaw nito",
        "Our best estimate for next month. Likely range: there is about an 8 in 10 chance the real price lands between these two amounts.": "Ang aming pinakamahusay na pagtataya para sa susunod na buwan. Malamang na saklaw: mga 8 sa 10 ang tsansa na nasa pagitan ng dalawang halagang ito ang totoong presyo.",
        "Usually off by": "Karaniwang lihis", "Based on PSA prices up to": "Batay sa presyo ng PSA hanggang", "How accurate is this?": "Gaano ito katumpak?",
        "Understand These Numbers": "Unawain ang mga Numerong Ito",
        "What does the likely range mean?": "Ano ang ibig sabihin ng malamang na saklaw?",
        "How was this estimate calculated? (step by step)": "Paano kinuwenta ang pagtatayang ito? (hakbang-hakbang)",
        "Think of a weather forecast that says": "Isipin ang ulat-panahon na nagsasabing",
        "\"80% chance of rain.\"": "\"80% tsansa ng ulan.\"",
        "The likely range works the same way: there is about an": "Ganito rin ang malamang na saklaw: may mga",
        "8 in 10 chance": "8 sa 10 na tsansa",
        "that the real price will land inside it.": "na mapupunta sa loob nito ang totoong presyo.",
        "1 in 10 chance lower": "1 sa 10 na tsansang mas mababa", "1 in 10 chance higher": "1 sa 10 na tsansang mas mataas",
        "the estimate is": "ang pagtataya ay",
        ". There is about an 8 in 10 chance the real price will be between": ". Mga 8 sa 10 ang tsansa na ang totoong presyo ay nasa pagitan ng",
        "and": "at",
        ", a 1 in 10 chance it will be lower, and a 1 in 10 chance it will be higher.": ", 1 sa 10 na tsansang mas mababa ito, at 1 sa 10 na tsansang mas mataas ito.",
        "Where the range comes from:": "Saan galing ang saklaw:",
        "Why later months have a wider range:": "Bakit mas malawak ang saklaw sa mga susunod na buwan:",
        "each month further ahead builds on an estimate instead of a real price, so small errors add up.": "ang bawat buwang mas malayo ay nakabatay sa pagtataya sa halip na sa totoong presyo, kaya nadadagdagan ang maliliit na pagkakamali.",
        "Likely Range": "Malamang na Saklaw", "Past Misses Added": "Idinagdag na Nakaraang Lihis",
        "Start with the latest PSA prices": "Magsimula sa pinakabagong presyo ng PSA",
        "Measure how the price has been moving": "Sukatin kung paano gumagalaw ang presyo",
        "Ask 300 decision trees and average their answers": "Tanungin ang 300 decision tree at kunin ang average ng sagot nila",
        "Apply the straight-line rule": "Gamitin ang tuwid na tuntunin",
        "decision tree": "decision tree", "A": "Ang",
        "is a list of yes-or-no questions learned from past months, for example:": "ay listahan ng mga tanong na oo-o-hindi na natutunan mula sa mga nakaraang buwan, halimbawa:",
        "\"Did the price fall last month? Is it the start of the year?\"": "\"Bumaba ba ang presyo noong nakaraang buwan? Simula ba ng taon?\"",
        "At the end of the questions, the tree gives the change that usually followed in similar past months.": "Sa dulo ng mga tanong, ibinibigay ng tree ang pagbabagong karaniwang sumunod sa mga katulad na nakaraang buwan.",
        "builds 300 such trees, each from a different random sample of past months since January 2018. Like asking 300 people instead of one, each tree gives its own guess, and the forest uses the": "ay bumubuo ng 300 ganitong tree, bawat isa mula sa ibang random na sample ng mga nakaraang buwan mula Enero 2018. Parang pagtatanong sa 300 tao sa halip na isa: may sariling hula ang bawat tree, at ginagamit ng forest ang",
        "average of all 300 guesses": "average ng lahat ng 300 hula",
        "The example questions show the idea. The real trees choose their own questions from the numbers in step 2.": "Halimbawa lamang ang mga tanong. Ang totoong mga tree ang pumipili ng sarili nilang tanong mula sa mga numero sa hakbang 2.",
        "Add the change to the latest price": "Idagdag ang pagbabago sa pinakabagong presyo",
        "Repeat for the next two months": "Ulitin para sa susunod na dalawang buwan",
        "Starting Price": "Panimulang Presyo", "Expected Change": "Inaasahang Pagbabago",
        "latest actual price": "pinakabagong aktwal na presyo", "previous month's estimate": "pagtataya sa nakaraang buwan",
        "Amounts are rounded to the nearest centavo.": "Ang mga halaga ay ni-round sa pinakamalapit na sentimo.",
        // ---- forecast accuracy
        "Usually off by about": "Karaniwang lihis nang mga", "average miss": "average na lihis", "months tested": "buwang sinubok", "methods compared": "pamamaraang inihambing",
        "How Each Method Did": "Resulta ng Bawat Pamamaraan", "Average Miss": "Average na Lihis",
        "Technical details": "Teknikal na detalye", "The Methods We Compared": "Ang mga Pamamaraang Inihambing", "How We Tested": "Paano Namin Sinubok",
        "Hide a past month": "Itago ang isang nakaraang buwan", "We pretend we do not know the price of a month that already happened.": "Nagkukunwari kaming hindi namin alam ang presyo ng isang buwang lumipas na.",
        "Estimate it": "Tantiyahin ito", "Each method estimates that month using only the months before it, just like a real forecast.": "Tinatantiya ng bawat pamamaraan ang buwang iyon gamit lamang ang mga naunang buwan, gaya ng totoong pagtataya.",
        "Compare with the real price": "Ihambing sa totoong presyo",
        "A method is used only if it beats simply repeating last month's price. Past accuracy does not guarantee future accuracy.": "Ginagamit lamang ang isang pamamaraan kung mas mahusay ito kaysa sa pag-uulit ng presyo noong nakaraang buwan. Hindi garantiya ang nakaraang katumpakan sa susunod.",
        "MAE is the average miss in pesos. RMSE counts big misses more. MAPE is the average miss in percent. A value below 1.00 in the last column means the method beat repeating last month's price.": "Ang MAE ay ang average na lihis sa piso. Mas binibigyang-bigat ng RMSE ang malalaking lihis. Ang MAPE ay ang average na lihis sa porsyento. Kapag mas mababa sa 1.00 ang huling hanay, mas mahusay ang pamamaraan kaysa sa pag-uulit ng presyo noong nakaraang buwan.",
        "RMSE vs Same as Last Month": "RMSE kumpara sa Kapareho ng Nakaraang Buwan",
        "Random Forest": "Random Forest", "Straight-Line Pattern": "Tuwid na Pattern", "Same as Last Month": "Kapareho ng Nakaraang Buwan",
        "Last Month Plus Recent Direction": "Nakaraang Buwan at Kamakailang Direksyon", "Weighted Recent Average": "Timbang na Kamakailang Average", "Same Month Last Year": "Parehong Buwan Noong Nakaraang Taon",
        "Machine learning that learns from past price changes": "Machine learning na natututo mula sa mga nakaraang pagbabago ng presyo",
        "Simple machine learning that fits a straight-line rule": "Simpleng machine learning na gumagamit ng tuwid na tuntunin",
        "Repeats the latest price": "Inuulit ang pinakabagong presyo", "Adds the average monthly change to the latest price": "Idinadagdag ang average na buwanang pagbabago sa pinakabagong presyo",
        "Gives more weight to recent months": "Mas binibigyang-bigat ang mga kamakailang buwan", "Uses the price from a year earlier": "Ginagamit ang presyo noong isang taon",
        "The simple benchmark. Next month's price is the same as this month's. Any other method must beat it to be used.": "Ang simpleng batayan. Ang presyo sa susunod na buwan ay kapareho ng ngayong buwan. Kailangang talunin ito ng ibang pamamaraan para magamit.",
        "Takes the latest price and adds the average monthly change over all past months.": "Kinukuha ang pinakabagong presyo at idinadagdag ang average na buwanang pagbabago sa lahat ng nakaraang buwan.",
        "Uses the price from the same month one year earlier. It works well only when prices repeat every year.": "Ginagamit ang presyo sa parehong buwan noong isang taon. Mabisa lamang ito kung umuulit ang presyo bawat taon.",
        "Averages past prices, giving the most weight to recent months, and follows the recent direction while letting it slowly fade.": "Kinukuha ang average ng mga nakaraang presyo, mas binibigyang-bigat ang mga kamakailang buwan, at sinusundan ang kamakailang direksyon habang unti-unti itong humihina.",
        "Machine learning. Learns one straight-line rule that links recent price changes and the time of year to the next month's change.": "Machine learning. Natututo ng isang tuwid na tuntunin na nag-uugnay sa mga kamakailang pagbabago ng presyo at sa panahon ng taon sa pagbabago sa susunod na buwan.",
        "Machine learning. Made of 300 decision trees. Each tree is a list of yes-or-no questions about recent price changes and the time of year, learned from a random sample of past months. Each tree guesses next month's change, and the forest uses the average of all 300 guesses, which is steadier than any single tree.": "Machine learning. Binubuo ng 300 decision tree. Ang bawat tree ay listahan ng mga tanong na oo-o-hindi tungkol sa mga kamakailang pagbabago ng presyo at sa panahon ng taon, na natutunan mula sa random na sample ng mga nakaraang buwan. Hinuhulaan ng bawat tree ang pagbabago sa susunod na buwan, at ginagamit ng forest ang average ng 300 hula, na mas matatag kaysa sa iisang tree.",
        "It looks at how the price moved over the last 1, 2 and 3 months, the direction over the last 3 and 6 months, and the time of year. It then finds similar situations in past years (from January 2018) and uses the changes that followed them.": "Tinitingnan nito ang galaw ng presyo sa huling 1, 2 at 3 buwan, ang direksyon sa huling 3 at 6 na buwan, at ang panahon ng taon. Hinahanap nito ang mga katulad na sitwasyon sa mga nakaraang taon (mula Enero 2018) at ginagamit ang mga pagbabagong sumunod dito.",
        "It uses the same recent price movements and time of year, and fits one straight-line rule to past years to estimate the next change.": "Ginagamit nito ang parehong kamakailang galaw ng presyo at panahon ng taon, at isang tuwid na tuntunin mula sa mga nakaraang taon para tantiyahin ang susunod na pagbabago.",
        "It assumes the price does not change, so the expected change is ₱0.00 each month.": "Ipinapalagay nitong hindi magbabago ang presyo, kaya ₱0.00 ang inaasahang pagbabago bawat buwan.",
        "It adds the average monthly change over all past months to the latest price.": "Idinadagdag nito ang average na buwanang pagbabago sa lahat ng nakaraang buwan sa pinakabagong presyo.",
        "It takes a weighted average of past prices, with the most weight on recent months, and lets the recent trend fade over time.": "Kinukuha nito ang timbang na average ng mga nakaraang presyo, mas mabigat ang mga kamakailang buwan, at unti-unting pinahihina ang kamakailang takbo.",
        "It uses the price of the same month one year earlier.": "Ginagamit nito ang presyo sa parehong buwan noong isang taon.",
        // ---- about
        "Rice prices in the Philippines, made easy to read.": "Presyo ng bigas sa Pilipinas, ginawang madaling basahin.",
        "RICECAST-PH turns official monthly rice prices into simple charts and short estimates, so anyone can see where prices are and where they may be heading.": "Ginagawa ng RICECAST-PH na simpleng tsart at maikling pagtataya ang opisyal na buwanang presyo ng bigas, para makita ng sinuman kung nasaan ang presyo at saan ito maaaring papunta.",
        "Official PSA data": "Opisyal na datos ng PSA", "Free to use": "Libreng gamitin", "No sign-up": "Walang pag-sign up",
        "Data source": "Pinagmulan ng datos", "Kinds of rice": "Uri ng bigas", "What You Can Do": "Ano ang Magagawa Mo",
        "See the latest prices": "Tingnan ang pinakabagong presyo", "The newest official monthly price for each kind of rice.": "Ang pinakabagong opisyal na buwanang presyo ng bawat uri ng bigas.",
        "Look back": "Balikan ang nakaraan", "Monthly prices since January 2018, with yearly summaries.": "Buwanang presyo mula Enero 2018, may buod bawat taon.",
        "Compare places": "Ihambing ang mga lugar", "Put the national average beside another place.": "Ilagay ang pambansang average katabi ng ibang lugar.",
        "Look ahead": "Tumingin sa hinaharap", "Estimates for the next three months, checked against past prices.": "Pagtataya para sa susunod na tatlong buwan, sinubok sa mga nakaraang presyo.",
        "Good to Know": "Mabuting Malaman", "Prices are monthly averages from PSA surveys, not live store prices.": "Ang mga presyo ay buwanang average mula sa survey ng PSA, hindi live na presyo sa tindahan.",
        "Estimates use past prices only. Sudden events such as storms or new policies can change prices quickly.": "Nakabatay lamang sa mga nakaraang presyo ang mga pagtataya. Mabilis na makapagbabago ng presyo ang biglaang pangyayari gaya ng bagyo o bagong patakaran.",
        "RICECAST-PH is independent and is not an official PSA website.": "Malaya ang RICECAST-PH at hindi ito opisyal na website ng PSA.",
        "Who Made It": "Sino ang Gumawa", "Developed by": "Ginawa nina", "Send Feedback": "Magpadala ng Feedback",
        // ---- help
        "How can we help?": "Paano kami makatutulong?", "Search the questions and terms below, or take a one-minute tour of the dashboard.": "Hanapin ang mga tanong at termino sa ibaba, o sundan ang isang minutong gabay sa dashboard.",
        "Search, for example: estimate, gap, print": "Maghanap, halimbawa: pagtataya, agwat, i-print", "Search help": "Maghanap sa tulong", "Take the Tour": "Simulan ang Gabay",
        "No matches. Try another word, or send us your question below.": "Walang tugma. Subukan ang ibang salita, o ipadala sa amin ang iyong tanong sa ibaba.",
        "Quick Start": "Mabilis na Simula", "Choose the Kind of Rice": "Piliin ang Uri ng Bigas",
        "Use the leaf box in the top bar: Regular-Milled, Well-Milled or Special Rice.": "Gamitin ang kahon na may dahon sa itaas: Regular-Milled, Well-Milled o Special na bigas.",
        "Choose a Place": "Pumili ng Lugar", "Use the pin box for the main place. Use Compare to add another place.": "Gamitin ang kahon na may pin para sa pangunahing lugar. Gamitin ang Ihambing para magdagdag ng ibang lugar.",
        "Read the Colours": "Basahin ang mga Kulay",
        "Green numbers are actual prices, purple numbers are estimates. Red ▲ means the price went up, blue ▼ means it went down.": "Ang berdeng numero ay aktwal na presyo, ang lila ay pagtataya. Ang pulang ▲ ay pagtaas ng presyo, ang asul na ▼ ay pagbaba.",
        "Save or Print": "I-save o I-print",
        "Download CSV for the numbers, or Print Report for a paper or PDF copy. On Price History, View Full Records lists every month.": "I-download ang CSV para sa mga numero, o I-print ang Ulat para sa papel o PDF na kopya. Sa Kasaysayan ng Presyo, nakalista ang bawat buwan sa Tingnan ang Buong Tala.",
        "Common Questions": "Mga Karaniwang Tanong", "Glossary": "Glosaryo",
        "Where do the prices come from?": "Saan galing ang mga presyo?", "From the Philippine Statistics Authority (PSA) OpenSTAT. They are the official monthly average retail prices.": "Mula sa Philippine Statistics Authority (PSA) OpenSTAT. Ito ang opisyal na buwanang average na retail na presyo.",
        "Are these the prices in my local store?": "Ito ba ang presyo sa tindahan malapit sa akin?", "Not exactly. They are averages from stores that PSA surveys each month. Your store's price may be higher or lower.": "Hindi eksakto. Average ito mula sa mga tindahang sinusurbey ng PSA bawat buwan. Maaaring mas mataas o mas mababa ang presyo sa inyong tindahan.",
        "How often is the data updated?": "Gaano kadalas ina-update ang datos?", "Once a month, after PSA publishes the newest month.": "Isang beses bawat buwan, pagkatapos ilathala ng PSA ang pinakabagong buwan.",
        "How is the forecast made?": "Paano ginagawa ang pagtataya?",
        "Six methods were tested on past prices and the most accurate one is used. On Next 3 Months, press \"How was this estimate calculated?\" to see every step with the real numbers.": "Anim na pamamaraan ang sinubok sa mga nakaraang presyo at ang pinakatumpak ang ginagamit. Sa Susunod na 3 Buwan, pindutin ang \"Paano kinuwenta ang pagtatayang ito?\" para makita ang bawat hakbang gamit ang totoong numero.",
        "Why is a year marked \"Partial\"?": "Bakit may taong \"Hindi buo\"?", "That year has fewer than 12 months of data, usually because the year is not over yet.": "Wala pang 12 buwang datos ang taong iyon, kadalasan dahil hindi pa tapos ang taon.",
        "How do I see every month in a date range?": "Paano ko makikita ang bawat buwan sa isang saklaw ng petsa?",
        "Set the dates in the top bar, open Price History, then press View Full Records. You can print it there.": "Itakda ang mga petsa sa itaas, buksan ang Kasaysayan ng Presyo, at pindutin ang Tingnan ang Buong Tala. Maaari mo itong i-print doon.",
        "Actual price": "Aktwal na presyo", "The official PSA average price for a month that has already happened.": "Ang opisyal na average na presyo ng PSA para sa buwang lumipas na.",
        "Estimate (forecast)": "Pagtataya", "The expected price for a coming month. It is not a guaranteed price.": "Ang inaasahang presyo para sa darating na buwan. Hindi ito garantisadong presyo.",
        "Likely range (80% range)": "Malamang na saklaw (80% na saklaw)",
        "There is about an 8 in 10 chance the real price lands inside this range, like a weather forecast's \"80% chance of rain.\"": "Mga 8 sa 10 ang tsansa na nasa loob ng saklaw na ito ang totoong presyo, gaya ng \"80% tsansa ng ulan\" sa ulat-panahon.",
        "Same as last month": "Kapareho ng nakaraang buwan", "The simplest guess: next month's price equals this month's. A method is used only if it beats this.": "Ang pinakasimpleng hula: ang presyo sa susunod na buwan ay kapareho ng ngayon. Ginagamit lamang ang isang pamamaraan kung matatalo nito ito.",
        "Average miss (MAE)": "Average na lihis (MAE)", "On average, how many pesos per kilo an estimate was off in testing.": "Sa karaniwan, ilang piso bawat kilo ang inilihis ng pagtataya sa pagsubok.",
        "RMSE": "RMSE", "Like the average miss, but big misses count more. Lower is better.": "Gaya ng average na lihis, pero mas mabigat ang malalaking lihis. Mas mababa, mas mabuti.",
        "MAPE": "MAPE", "The average miss in percent of the price.": "Ang average na lihis bilang porsyento ng presyo.",
        "Gap": "Agwat", "One place's price minus the other place's price in the same month.": "Ang presyo ng isang lugar bawas ang presyo ng ibang lugar sa parehong buwan.",
        "Year-to-year": "Kumpara noong nakaraang taon", "Three-month trend": "Takbo sa 3 buwan",
        "Increasing or Decreasing if the price moved more than 1% in three months. Otherwise Relatively Stable.": "Tumataas o Bumababa kung gumalaw ang presyo nang higit 1% sa tatlong buwan. Kung hindi, Halos Hindi Nagbabago.",
        "A year with fewer than 12 months of data.": "Taong may mas kaunti sa 12 buwang datos.",
        "Regular-Milled, Well-Milled, Special Rice": "Regular-Milled, Well-Milled, Special na Bigas",
        "The three kinds of rice PSA tracks. They differ in milling and quality, so their prices differ.": "Ang tatlong uri ng bigas na sinusubaybayan ng PSA. Magkakaiba ang paggiling at kalidad nila, kaya magkakaiba rin ang presyo.",
        "Report a wrong number, a page that does not work, or an idea. Do not include passwords or other private information.": "Iulat ang maling numero, pahinang hindi gumagana, o isang ideya. Huwag isama ang password o ibang pribadong impormasyon.",
        "Topic": "Paksa", "Message": "Mensahe", "Wrong or missing number": "Mali o nawawalang numero", "Page not working": "Hindi gumagana ang pahina", "Suggestion": "Mungkahi", "Other": "Iba pa",
        "Send Feedback opens a GitHub feedback form in a new tab, filled in with this message. A free GitHub account is needed to submit it.": "Bubuksan ng Magpadala ng Feedback ang isang GitHub form sa bagong tab, may laman na ang mensaheng ito. Kailangan ng libreng GitHub account para maipadala ito.",
        "Send Feedback opens your email app with this message.": "Bubuksan ng Magpadala ng Feedback ang iyong email app kasama ang mensaheng ito.",
        "Please write a message first.": "Pakisulat muna ang mensahe.",
        // ---- privacy
        "Privacy, Terms and Accessibility": "Privacy, Mga Tuntunin at Accessibility",
        "How this website handles information, the terms for using it, and how it supports all users.": "Paano pinangangasiwaan ng website ang impormasyon, ang mga tuntunin sa paggamit nito, at paano nito sinusuportahan ang lahat ng gumagamit.",
        "Privacy Notice": "Abiso sa Privacy", "Terms of Use": "Mga Tuntunin ng Paggamit", "Accessibility": "Accessibility",
        "This notice follows the Data Privacy Act of 2012 (Republic Act No. 10173). Last updated: December 2026.": "Sumusunod ang abisong ito sa Data Privacy Act of 2012 (Republic Act No. 10173). Huling na-update: Disyembre 2026.",
        "What we collect.": "Ano ang kinokolekta namin.",
        "Using this website needs no account and collects no personal information. The rice prices are public statistics from the Philippine Statistics Authority (PSA).": "Hindi kailangan ng account sa website na ito at wala itong kinokolektang personal na impormasyon. Ang mga presyo ng bigas ay pampublikong estadistika mula sa Philippine Statistics Authority (PSA).",
        "Settings saved on your device.": "Mga setting na naka-save sa iyong device.",
        "Your choices, such as the kind of rice, places and language, are saved in your own browser so they stay on your next visit. They are not sent to us. You can remove them by clearing this website's data in your browser.": "Naka-save sa sarili mong browser ang iyong mga pinili, gaya ng uri ng bigas, mga lugar at wika, para manatili ito sa susunod mong pagbisita. Hindi ito ipinapadala sa amin. Maaari mo itong burahin sa pag-clear ng datos ng website na ito sa iyong browser.",
        "Feedback.": "Feedback.",
        "If you send feedback, it goes through your email app or GitHub, and we receive only what you write. We use it only to fix and improve the website.": "Kapag nagpadala ka ng feedback, dumadaan ito sa iyong email app o GitHub, at ang isinulat mo lamang ang natatanggap namin. Ginagamit lamang namin ito para ayusin at pagbutihin ang website.",
        "Services we use.": "Mga serbisyong ginagamit namin.",
        "The website is served by a web host, reads prices from a Supabase database, and loads fonts from Google Fonts and the chart library from a public content network. Like any website, these services may record technical data such as your IP address.": "Inihahain ang website ng isang web host, kumukuha ng presyo mula sa Supabase database, at naglo-load ng font mula sa Google Fonts at ng chart library mula sa pampublikong network. Gaya ng anumang website, maaaring magtala ang mga serbisyong ito ng teknikal na datos tulad ng iyong IP address.",
        "Prices come from PSA OpenSTAT and are monthly averages from surveyed outlets, not live store prices. Estimates are based on past prices only and are not guaranteed. Do not use them as the only basis for buying, selling or policy decisions.": "Ang mga presyo ay mula sa PSA OpenSTAT at mga buwanang average mula sa sinurbey na tindahan, hindi live na presyo. Nakabatay lamang sa mga nakaraang presyo ang mga pagtataya at hindi garantisado. Huwag itong gawing tanging batayan sa pagbili, pagbebenta o paggawa ng patakaran.",
        "You may use and share the numbers with credit to the Philippine Statistics Authority (PSA) OpenSTAT as the source. RICECAST-PH is independent and is not an official PSA or government website.": "Maaari mong gamitin at ibahagi ang mga numero basta banggitin ang Philippine Statistics Authority (PSA) OpenSTAT bilang pinagmulan. Malaya ang RICECAST-PH at hindi ito opisyal na website ng PSA o ng pamahalaan.",
        "We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2, level AA. Pages work with a keyboard, buttons are at least 44 pixels where possible, charts have text descriptions, and every number shown is also available as a table or CSV download.": "Layunin naming sumunod sa Web Content Accessibility Guidelines (WCAG) 2.2, level AA. Gumagana ang mga pahina gamit ang keyboard, hindi bababa sa 44 pixel ang mga button kung maaari, may paglalarawan sa teksto ang mga tsart, at makukuha rin ang bawat numero bilang talaan o CSV.",
        "If something is hard to use, please tell us through": "Kung may mahirap gamitin, sabihin sa amin sa pamamagitan ng",
        "Data: Philippine Statistics Authority (PSA) OpenSTAT. Prices are monthly averages in PHP per kg. Forecasts are estimates, not guaranteed prices.": "Datos: Philippine Statistics Authority (PSA) OpenSTAT. Ang mga presyo ay buwanang average sa PHP bawat kg. Ang mga pagtataya ay tantiya, hindi garantisadong presyo.",
        // ---- print header
        "Philippine Rice Retail Price Trend Analysis and Forecasting": "Pagsusuri at Pagtataya ng Retail na Presyo ng Bigas sa Pilipinas",
        "COMMODITY": "PRODUKTO", "UNIT": "YUNIT", "LOCATIONS": "MGA LUGAR", "DATA COVERAGE": "SAKLAW NG DATOS", "DATA SOURCE": "PINAGMULAN NG DATOS", "GENERATED": "GINAWA",
        "Philippine Peso (PHP) per kg": "Piso ng Pilipinas (PHP) bawat kg",
        "Rice Price Analysis Report": "Ulat sa Pagsusuri ng Presyo ng Bigas", "Past Rice Prices Report": "Ulat sa Nakaraang Presyo ng Bigas", "Rice Price Changes Report": "Ulat sa Pagbabago ng Presyo ng Bigas",
        "Rice Price Forecast: Next 3 Months": "Pagtataya ng Presyo ng Bigas: Susunod na 3 Buwan", "Forecast Accuracy Report": "Ulat sa Katumpakan ng Pagtataya",
        "RICECAST-PH Help and Glossary": "Tulong at Glosaryo ng RICECAST-PH", "Monthly Rice Price Records": "Buwanang Tala ng Presyo ng Bigas",
        // ---- Where to Buy Cheaper (the page text itself is chosen in app.js)
        "Where to Buy Cheaper": "Saan Mas Mura", "Where to Buy Cheaper in Cebu": "Saan Mas Mura sa Cebu",
        "Cheapest rice in Cebu public markets, DA-7 prices": "Pinakamurang bigas sa mga palengke ng Cebu, presyo ng DA-7",
    });
    PATTERNS.push(
        [/^Difference from (.+)$/, (m, a) => "Agwat mula sa " + tr(a)],
        [/^Simple rule: (.+)$/, (m, a) => "Simpleng tuntunin: " + tr(a)],
        [/^(.+) uses the last real price \((.+)\) as its estimate, because no method beat it in testing\. That is why all 3 months show the same estimate, while the likely range gets wider\.$/, "Ginagamit ng $1 ang huling totoong presyo ($2) bilang pagtataya, dahil walang pamamaraang tumalo rito sa pagsubok. Kaya pareho ang pagtataya sa 3 buwan, pero lumalapad ang malamang na saklaw."],
        [/^Each cell shows the latest price and, under it, the difference from (.+)\.$/, (m, a) => "Ipinapakita ng bawat cell ang huling presyo at, sa ilalim nito, ang agwat mula sa " + tr(a) + "."],
        [/^PHP per kg · (.+) · These buttons change this chart only\.$/, "PHP bawat kg · $1 · Ang mga button na ito ay para sa tsart na ito lamang."],
        [/^The estimates start after (.+)\. Set the date range to end at (.+) to see them on this chart\.$/, "Nagsisimula ang mga pagtataya pagkatapos ng $1. Itakda ang saklaw ng petsa hanggang $2 para makita ang mga ito sa tsart."],
        [/^Monthly prices of the chosen kinds of rice in (.+)$/, "Buwanang presyo ng mga napiling uri ng bigas sa $1"],
        [/^No results for "(.*)"\. Try another word, such as price, Cebu, special or estimate\.$/, "Walang resulta para sa \"$1\". Subukan ang ibang salita, gaya ng presyo, Cebu, special o pagtataya."],
        [/^(\d+) \/ 2000$/, "$1 / 2000"],
        [/^(.+) \| RICECAST-PH$/, (m, a) => tr(a) + " | RICECAST-PH"],
        [/^(.+): Latest Price$/, "$1: Pinakabagong Presyo"],
        [/^(.+): Last Three Months$/, "$1: Huling Tatlong Buwan"],
        [/^Forecast for (.+)$/, "Pagtataya para sa $1"],
        [/^(.+) estimate$/, "$1 (pagtataya)"],
        [/^Remove (.+)$/, "Alisin ang $1"],
        [/^View monthly prices for (.+)$/, "Tingnan ang buwanang presyo ng $1"],
        [/^Average for (\d{4}) \((\d+) months?\)$/, "Average sa $1 ($2 buwan)"],
        [/^Average for (\d{4})$/, "Average sa $1"],
        [/^Step (\d+) of (\d+)$/, "Hakbang $1 sa $2"],
        [/^(\d+) months$/, "$1 buwan"],
        [/^(\d+) years$/, "$1 taon"],
        [/^(.+) per kilo$/, "$1 bawat kilo"],
        [/^(.+) · PHP per kg · Source: PSA OpenSTAT$/, "$1 · PHP bawat kg · Pinagmulan: PSA OpenSTAT"],
        [/^(.+) · Monthly average retail price in PHP per kg · (\d+) months?$/, "$1 · Buwanang average na retail na presyo sa PHP bawat kg · $2 buwan"],
        [/^(.+) · PHP per kg · (.+)$/, "$1 · PHP bawat kg · $2"],
        [/^(.+) vs previous month$/, "$1 kumpara sa nakaraang buwan"],
        [/^vs latest · Likely range (.+) to (.+)$/, "kumpara sa pinakabago · Malamang na saklaw: $1 hanggang $2"],
        [/^\) · Likely range (.+) to (.+)$/, ") · Malamang na saklaw: $1 hanggang $2"],
        [/^(₱[\d.,]+) to (₱[\d.,]+)$/, "$1 hanggang $2"],
        [/^vs (.+) \($/, "kumpara sa $1 ("],
        [/^vs (.+)$/, "kumpara sa $1"],
        [/^Partial year: (\d+) of 12 months recorded\.$/, "Hindi buong taon: $1 sa 12 buwan ang may tala."],
        [/^Change last month \((.+) to (.+)\)$/, "Pagbabago noong nakaraang buwan ($1 hanggang $2)"],
        [/^Change the month before \((.+) to (.+)\)$/, "Pagbabago noong naunang buwan ($1 hanggang $2)"],
        [/^Change three months ago \((.+) to (.+)\)$/, "Pagbabago tatlong buwan na ang nakalipas ($1 hanggang $2)"],
        [/^Change over the last (\d+) months \((.+) to (.+)\)$/, "Pagbabago sa huling $1 buwan ($2 hanggang $3)"],
        [/^Estimate (₱[\d.,]+)$/, "Pagtataya $1"],
        [/^(\w{3} \d{4}) Estimate$/, "Pagtataya sa $1"],
        [/^Average miss in pesos per kilo when tested on past months\. A shorter bar is better\. The last column is what each method expects for (.+)\.$/, "Average na lihis sa piso bawat kilo noong sinubok sa mga nakaraang buwan. Mas maikli ang bar, mas mabuti. Ang huling hanay ay ang inaasahan ng bawat pamamaraan para sa $1."],
        [/^These are the official prices for (.+), (.+), for the last (\d+) months\.$/, "Ito ang opisyal na presyo para sa $1, $2, sa huling $3 buwan."],
        [/^The live database did not return (.+) records, so this page shows the saved copy of the same PSA records \(latest month: (.+)\)\.$/, "Walang ibinalik na tala ng $1 ang live na database, kaya ipinapakita ng pahinang ito ang naka-save na kopya ng parehong tala ng PSA (pinakabagong buwan: $2)."],
        [/^An analytical report on the monthly retail prices\s+of (.+) in the Philippines\.$/, "Isang ulat-pagsusuri sa buwanang retail na presyo ng $1 sa Pilipinas."],
        [/^\. Adding these to the estimate gives the range: (.+) and (.+)\.$/, ". Kapag idinagdag ito sa pagtataya, makukuha ang saklaw: $1 at $2."],
        [/^\. For (.+), the average guess is a change of$/, ". Para sa $1, ang average na hula ay pagbabagong"],
        [/^(.+?) For (\w{3} \d{4}), this gives a change of$/, (m, a, b) => tr(a) + " Para sa " + b + ", ito ay pagbabagong"],
        [/^It uses one straight-line rule, learned from past months, that turns the numbers in step 2 into an expected change\. For (.+), the expected change is$/, "Gumagamit ito ng isang tuwid na tuntunin, natutunan mula sa mga nakaraang buwan, na ginagawang inaasahang pagbabago ang mga numero sa hakbang 2. Para sa $1, ang inaasahang pagbabago ay"],
        [/^It is used for (.+) because no other method was more accurate in testing\.$/, "Ginagamit ito para sa $1 dahil walang ibang pamamaraang mas tumpak sa pagsubok."],
        [/^made the best estimates for (.+), so it is the one used\. It was ([\d.]+)% more accurate than simply repeating last month's price\.$/, "ang may pinakamahusay na pagtataya para sa $1, kaya ito ang ginagamit. $2% itong mas tumpak kaysa sa pag-uulit lamang ng presyo noong nakaraang buwan."],
        [/^No method beat simply repeating last month's price for (.+), so the estimate for (.+) is the latest price\.$/, "Walang pamamaraang nakatalo sa pag-uulit ng presyo noong nakaraang buwan para sa $1, kaya ang pagtataya para sa $2 ay ang pinakabagong presyo."],
        [/^This is the estimate for (.+)\.$/, "Ito ang pagtataya para sa $1."],
        [/^The (.+) estimate becomes the starting price for the next month, and so on\.$/, "Ang pagtataya para sa $1 ang magiging panimulang presyo sa susunod na buwan, at ganoon din sa kasunod."],
        [/^The method does not guess the price directly\. It looks at these numbers, worked out from the table above, and the time of year \((.+)\):$/, "Hindi direktang hinuhulaan ng pamamaraan ang presyo. Tinitingnan nito ang mga numerong ito, na kinuwenta mula sa talaan sa itaas, at ang panahon ng taon ($1):"],
        [/^For (.+):$/, "Para sa $1:"],
        [/^How (.+) works$/, (m, a) => "Paano gumagana ang " + tr(a)],
        [/^We measure how far off each estimate was, then repeat this for (\d+) months\.$/, "Sinusukat namin kung gaano kalihis ang bawat pagtataya, at inuulit ito sa $1 na buwan."],
        [/^we tested the method on (\d+) past months and noted how far off it was each time\. Leaving out the biggest 1 in 10 misses on each side, the misses went from$/, "sinubok namin ang pamamaraan sa $1 na nakaraang buwan at itinala kung gaano ito kalihis bawat beses. Kapag inalis ang pinakamalalaking 1 sa 10 na lihis sa bawat panig, ang mga lihis ay mula"],
        [/^(\d) months ahead\. Estimates further ahead are less certain, so the likely range is wider\.$/, "$1 buwan mula ngayon. Hindi gaanong tiyak ang pagtatayang mas malayo, kaya mas malawak ang malamang na saklaw."],
        [/^Forecast out of date for (.+)\.$/, "Luma na ang pagtataya para sa $1."],
        [/^No forecast is saved for (.+) yet\.$/, "Wala pang naka-save na pagtataya para sa $1."],
        [/^Bar chart of average (.+)$/, (m) => m]
    );
})();
