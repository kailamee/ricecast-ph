/* RICECAST-PH public home page (index.html).
   - Latest prices and a small chart for each kind of rice: Supabase first, saved copy (data/prices.json) if it fails.
   - Next-month estimates and the accuracy figure come from data/forecasts.json and data/model_metrics.json.
   - English / Filipino language switch, mobile menu, and a CSV download of every price shown. */
(() => {
    "use strict";

    const CONFIG = window.CONFIG || {};
    const $ = (s) => document.querySelector(s);
    const $$ = (s) => Array.from(document.querySelectorAll(s));
    const LANG_KEY = "ricecast.lang";
    // The home page shows the national price (the reference place). Other places are compared in the dashboard.
    const PLACES = [CONFIG.REFERENCE_LOCATION || "Philippines"];
    // Line and dot colours come from config.js (LOCATIONS), so any place keeps its own colour.
    const colorOf = (place) => ((CONFIG.LOCATIONS || {})[place] || {}).color || "#1F7A4D";
    const MONTHS = {
        en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
        fil: ["Ene", "Peb", "Mar", "Abr", "May", "Hun", "Hul", "Ago", "Set", "Okt", "Nob", "Dis"],
    };
    // Used only if data/prices.json has no "commodities" section.
    const FALLBACK_KINDS = [
        { key: "regular", name: "Rice, Regular-Milled, 1 KG" },
        { key: "well-milled", name: "Rice, Well-Milled, 1 KG" },
        { key: "special", name: "Rice, Special, 1 KG" },
    ];

    /* ---------- text in both languages ---------- */
    const T = {
        en: {
            skip: "Skip to main content",
            utilNote: "Independent Analysis of Official Philippine Statistics Authority (PSA) Data. Not an Official Government Website.",
            updated: "Data updated:", langAria: "Choose language", menuAria: "Open menu",
            navHome: "Home", navPrices: "Prices", navFeatures: "Features", navHow: "How It Works", navFaq: "FAQ",
            openDash: "Open Dashboard", badge: "Official PSA monthly prices",
            h1a: "Know what rice costs.", h1b: "See what may come next.",
            lead: "Explore official monthly retail prices of regular-milled, well-milled and special rice in the Philippines, compare the national average with other places, and see a next-month estimate that was tested against past prices.",
            howToUse: "See How It Works", trust1: "Source: PSA OpenSTAT", trust2: "monthly records", trust3: "No sign-up needed",
            cardTitle: "Latest Rice Prices", perKg: "PHP per kg", kindAria: "Kind of rice", loading: "Loading prices…",
            cardNote: "Estimates come from past PSA prices. They are not guaranteed market prices.", cardNoteLink: "How estimates are made",
            doTitle: "What You Can Do", doSub: "Everything is free and open to everyone. No account or sign-up is needed.",
            f1t: "Check Latest Prices", f1p: "See the newest PSA monthly price per kilo and how it changed from last month and last year.", f1l: "View prices",
            f2t: "Compare Places", f2p: "Put another place beside the national average and see the price gap in pesos and percent.", f2l: "Compare",
            f3t: "See the Forecast", f3p: "A next-month estimate with an 80% range, and what every model expected.", f3l: "Open forecast",
            f4t: "Check the Accuracy", f4p: "Each model was tested on 70 past months. See which one did best and by how much.", f4l: "See results",
            howTitle: "How It Works", howSub: "From the official PSA table to a tested estimate, in four steps.",
            s1t: "Official PSA Data", s1p: "Monthly retail prices from PSA OpenSTAT for three kinds of rice.",
            s2t: "Checked and Cleaned", s2p: "Missing months, duplicates and large jumps are checked. No number is invented.",
            s3t: "Models Tested", s3p: "Six models predict each past month using only earlier data: 70 tests per place.",
            s4t: "Best Estimate Shown", s4p: "A model is used only if it beats simply repeating the last price.",
            dataTitle: "About the Data",
            dataA: "Source: PSA OpenSTAT, Retail Prices of Agricultural Commodities (2018-based). Coverage: the Philippines (national average) and selected places,",
            dataB: "Updated when PSA publishes a new month.", readMethod: "Read the Method", downloadCsv: "Download Data (CSV)",
            faqTitle: "Common Questions",
            q1: "Where do the prices come from?", a1: "From the Philippine Statistics Authority (PSA) OpenSTAT table of retail prices of agricultural commodities. They are monthly averages from surveyed outlets.",
            q2: "Are these today’s store prices?", a2a: "No. They are official monthly averages. The newest month is", a2b: "Store prices on a given day can differ.",
            q3: "How accurate is the forecast?", a3a: "For the national price of regular-milled rice, the selected model missed by about", a3b: "per kilo on average in testing. Details for every place and kind of rice are on the Forecast Accuracy page.",
            q4: "Do I need an account?", a4: "No. Everything is free to view and download. The website does not ask for or store personal information.",
            q5: "How often is it updated?", a5: "When PSA publishes a new month. The month of the latest data is always shown at the top of the page.",
            fbText: "Found a wrong number or have a suggestion?", fbBtn: "Send Feedback",
            fbTitle: "Send Feedback", fbIntro: "Tell us about a wrong number, a page that does not work, or an idea. We read every message.",
            fbTopic: "Topic", fbT1: "Wrong or missing number", fbT2: "Page not working", fbT3: "Suggestion", fbT4: "Question", fbT5: "Other",
            fbMsg: "Message", fbEmail: "Your email (optional, only if you want a reply)",
            fbNote: "Your message is sent to the RICECAST-PH team by email. Do not include passwords or other private information.",
            fbSend: "Send", fbSending: "Sending…", fbOk: "Thank you! Your feedback was sent.",
            fbDoneTitle: "Feedback Sent", fbDoneText: "Thank you! Your feedback was sent to the RICECAST-PH team.", fbOkBtn: "OK",
            fbErr: "Sorry, your feedback could not be sent. Check your internet connection and try again.",
            fbEmpty: "Please write a message first.", fbBadEmail: "Please check your email address, or leave it empty.",
            footAbout: "Rice price analysis and forecasting for the Philippines. Prices are PSA monthly averages, not live store prices. Estimates are not guaranteed.",
            footExplore: "Explore", lnkPrices: "Latest Prices", lnkFaq: "Common Questions",
            footAboutT: "About", lnkPrivacy: "Privacy Notice", lnkTerms: "Terms of Use", lnkA11y: "Accessibility",
            legalTitle: "Privacy, Terms and Accessibility", closeAria: "Close",
            privacy1: "This website needs no account and collects no personal information. Your choices, such as language and kind of rice, are saved only in your own browser. This notice follows the Data Privacy Act of 2012 (Republic Act No. 10173).",
            privacy2: "The website is served by a web host, reads prices from a Supabase database, and loads fonts and the chart library from public networks. Like any website, these services may record technical data such as your IP address. Feedback is sent to us by email through a form service (EmailJS or Web3Forms), and only what you write is received.",
            terms1: "Prices come from PSA OpenSTAT and are monthly averages, not live store prices. Estimates use past prices only and are not guaranteed, so do not use them as the only basis for buying, selling or policy decisions. You may share the numbers with credit to PSA OpenSTAT. RICECAST-PH is independent and is not a PSA or government website.",
            a11y1: "We aim to meet WCAG 2.2 level AA. The pages work with a keyboard, buttons are large enough to tap, charts have text descriptions, and every price can be downloaded as a CSV file. If something is hard to use, please send us feedback.",
            version: "Version 1.0", footData: "Data: Philippine Statistics Authority (PSA) OpenSTAT", footCode: "Source code on GitHub",
            // used by the script
            to: "to", estimateFor: "Estimate for", vsPrev: "vs", modelRF: "Random Forest", modelNaive: "Last-price baseline",
            noEstimate: "No estimate", savedCopy: "Showing the saved copy of the same PSA records. The live database could not be reached.",
            unavailable: "Prices are temporarily unavailable. Please try again later.",
            chartFail: "The chart could not load. Check your internet connection.",
            kinds: { regular: "Regular-Milled", "well-milled": "Well-Milled", special: "Special" },
        },
        fil: {
            skip: "Lumaktaw sa pangunahing nilalaman",
            utilNote: "Malayang pagsusuri ng opisyal na datos ng Philippine Statistics Authority (PSA). Hindi ito opisyal na website ng pamahalaan.",
            updated: "Na-update ang datos:", langAria: "Pumili ng wika", menuAria: "Buksan ang menu",
            navHome: "Simula", navPrices: "Presyo", navFeatures: "Mga Tampok", navHow: "Paano Ito Gumagana", navFaq: "Mga Tanong",
            openDash: "Buksan ang Dashboard", badge: "Opisyal na buwanang presyo mula sa PSA",
            h1a: "Alamin ang presyo ng bigas.", h1b: "Tingnan ang maaaring susunod.",
            lead: "Tingnan ang opisyal na buwanang retail na presyo ng regular-milled, well-milled at special na bigas sa Pilipinas, ihambing ang pambansang average sa iba pang lugar, at alamin ang pagtataya para sa susunod na buwan na sinubok sa mga nakaraang presyo.",
            howToUse: "Tingnan Kung Paano Ito Gumagana", trust1: "Pinagmulan: PSA OpenSTAT", trust2: "buwanang tala", trust3: "Walang kailangang pag-sign up",
            cardTitle: "Pinakabagong Presyo ng Bigas", perKg: "PHP bawat kg", kindAria: "Uri ng bigas", loading: "Kinukuha ang mga presyo…",
            cardNote: "Ang mga pagtataya ay batay sa mga nakaraang presyo ng PSA. Hindi ito garantisadong presyo sa merkado.", cardNoteLink: "Paano ginagawa ang pagtataya",
            doTitle: "Ano ang Magagawa Mo", doSub: "Libre at bukas sa lahat. Walang kailangang account o pag-sign up.",
            f1t: "Tingnan ang Pinakabagong Presyo", f1p: "Alamin ang pinakabagong buwanang presyo ng PSA bawat kilo at kung paano ito nagbago mula noong nakaraang buwan at taon.", f1l: "Tingnan ang presyo",
            f2t: "Ihambing ang mga Lugar", f2p: "Ilagay ang ibang lugar katabi ng pambansang average at makita ang agwat sa piso at porsyento.", f2l: "Ihambing",
            f3t: "Tingnan ang Pagtataya", f3p: "Pagtataya para sa susunod na buwan na may 80% na saklaw, at ang inaasahan ng bawat modelo.", f3l: "Buksan ang pagtataya",
            f4t: "Suriin ang Katumpakan", f4p: "Bawat modelo ay sinubok sa 70 nakaraang buwan. Alamin kung alin ang pinakamahusay at gaano kalaki ang lamang.", f4l: "Tingnan ang resulta",
            howTitle: "Paano Ito Gumagana", howSub: "Mula sa opisyal na talaan ng PSA hanggang sa nasubok na pagtataya, sa apat na hakbang.",
            s1t: "Opisyal na Datos ng PSA", s1p: "Buwanang retail na presyo mula sa PSA OpenSTAT para sa tatlong uri ng bigas.",
            s2t: "Sinuri at Nilinis", s2p: "Sinusuri ang nawawalang buwan, dobleng tala at malalaking pagtalon. Walang inimbentong numero.",
            s3t: "Sinubok ang mga Modelo", s3p: "Anim na modelo ang humuhula sa bawat nakaraang buwan gamit lamang ang naunang datos: 70 pagsubok bawat lugar.",
            s4t: "Ipinapakita ang Pinakamahusay", s4p: "Ginagamit lamang ang isang modelo kung mas mahusay ito kaysa sa pag-uulit ng huling presyo.",
            dataTitle: "Tungkol sa Datos",
            dataA: "Pinagmulan: PSA OpenSTAT, Retail Prices of Agricultural Commodities (2018-based). Saklaw: Pilipinas (pambansang average) at mga piling lugar,",
            dataB: "Ina-update kapag naglathala ang PSA ng bagong buwan.", readMethod: "Basahin ang Pamamaraan", downloadCsv: "I-download ang Datos (CSV)",
            faqTitle: "Mga Karaniwang Tanong",
            q1: "Saan galing ang mga presyo?", a1: "Mula sa talaan ng Philippine Statistics Authority (PSA) OpenSTAT ng retail na presyo ng mga produktong agrikultural. Ito ay buwanang average mula sa mga sinurbey na tindahan.",
            q2: "Ito ba ang presyo sa tindahan ngayong araw?", a2a: "Hindi. Ito ay opisyal na buwanang average. Ang pinakabagong buwan ay", a2b: "Maaaring iba ang presyo sa tindahan sa isang partikular na araw.",
            q3: "Gaano katumpak ang pagtataya?", a3a: "Para sa pambansang presyo ng regular-milled na bigas, ang napiling modelo ay nagkamali ng mga", a3b: "bawat kilo sa karaniwan noong sinubok. Nasa pahina ng Forecast Accuracy ang detalye para sa bawat lugar at uri ng bigas.",
            q4: "Kailangan ko ba ng account?", a4: "Hindi. Libre ang pagtingin at pag-download. Hindi humihingi o nagtatago ng personal na impormasyon ang website.",
            q5: "Gaano kadalas ito ina-update?", a5: "Kapag naglathala ang PSA ng bagong buwan. Laging nakasaad sa itaas ng pahina ang buwan ng pinakabagong datos.",
            fbText: "May nakitang maling numero o may mungkahi?", fbBtn: "Magpadala ng Feedback",
            fbTitle: "Magpadala ng Feedback", fbIntro: "Sabihin sa amin ang maling numero, pahinang hindi gumagana, o isang ideya. Binabasa namin ang bawat mensahe.",
            fbTopic: "Paksa", fbT1: "Mali o nawawalang numero", fbT2: "Hindi gumagana ang pahina", fbT3: "Mungkahi", fbT4: "Tanong", fbT5: "Iba pa",
            fbMsg: "Mensahe", fbEmail: "Iyong email (hindi kailangan, kung gusto mo lang ng sagot)",
            fbNote: "Ipapadala ang iyong mensahe sa RICECAST-PH sa pamamagitan ng email. Huwag isama ang password o ibang pribadong impormasyon.",
            fbSend: "Ipadala", fbSending: "Ipinapadala…", fbOk: "Salamat! Naipadala na ang iyong feedback.",
            fbDoneTitle: "Naipadala ang Feedback", fbDoneText: "Salamat! Naipadala na ang iyong feedback sa RICECAST-PH.", fbOkBtn: "OK",
            fbErr: "Paumanhin, hindi naipadala ang iyong feedback. Suriin ang iyong internet at subukang muli.",
            fbEmpty: "Pakisulat muna ang mensahe.", fbBadEmail: "Pakisuri ang iyong email, o iwanang blangko.",
            footAbout: "Pagsusuri at pagtataya ng presyo ng bigas para sa Pilipinas. Ang mga presyo ay buwanang average ng PSA, hindi live na presyo sa tindahan. Hindi garantisado ang mga pagtataya.",
            footExplore: "Tuklasin", lnkPrices: "Pinakabagong Presyo", lnkFaq: "Mga Karaniwang Tanong",
            footAboutT: "Tungkol", lnkPrivacy: "Abiso sa Privacy", lnkTerms: "Mga Tuntunin ng Paggamit", lnkA11y: "Accessibility",
            legalTitle: "Privacy, Mga Tuntunin at Accessibility", closeAria: "Isara",
            privacy1: "Hindi kailangan ng account ang website na ito at wala itong kinokolektang personal na impormasyon. Ang iyong mga pinili, gaya ng wika at uri ng bigas, ay naka-save lamang sa sarili mong browser. Sumusunod ang abisong ito sa Data Privacy Act of 2012 (Republic Act No. 10173).",
            privacy2: "Ang website ay inihahain ng isang web host, kumukuha ng presyo mula sa isang Supabase database, at naglo-load ng mga font at chart library mula sa mga pampublikong network. Gaya ng anumang website, maaaring magtala ang mga serbisyong ito ng teknikal na datos tulad ng iyong IP address. Ipinapadala sa amin ang feedback sa pamamagitan ng email gamit ang isang serbisyo ng form (EmailJS o Web3Forms), at ang isinulat mo lamang ang natatanggap.",
            terms1: "Ang mga presyo ay mula sa PSA OpenSTAT at mga buwanang average, hindi live na presyo sa tindahan. Ang mga pagtataya ay batay lamang sa mga nakaraang presyo at hindi garantisado, kaya huwag itong gawing tanging batayan sa pagbili, pagbebenta o paggawa ng patakaran. Maaari mong ibahagi ang mga numero basta banggitin ang PSA OpenSTAT. Ang RICECAST-PH ay malaya at hindi website ng PSA o ng pamahalaan.",
            a11y1: "Layunin naming sumunod sa WCAG 2.2 level AA. Gumagana ang mga pahina gamit ang keyboard, sapat ang laki ng mga button para pindutin, may paglalarawan sa teksto ang mga tsart, at maaaring i-download ang bawat presyo bilang CSV file. Kung may mahirap gamitin, mangyaring magpadala ng feedback.",
            version: "Bersyon 1.0", footData: "Datos: Philippine Statistics Authority (PSA) OpenSTAT", footCode: "Source code sa GitHub",
            to: "hanggang", estimateFor: "Pagtataya para sa", vsPrev: "kumpara sa", modelRF: "Random Forest", modelNaive: "Huling presyo (baseline)",
            noEstimate: "Walang pagtataya", savedCopy: "Ipinapakita ang naka-save na kopya ng parehong tala ng PSA. Hindi maabot ang live na database.",
            unavailable: "Pansamantalang hindi makuha ang mga presyo. Pakisubukang muli mamaya.",
            chartFail: "Hindi ma-load ang tsart. Suriin ang iyong koneksyon sa internet.",
            kinds: { regular: "Regular-Milled", "well-milled": "Well-Milled", special: "Special" },
        },
    };

    // Coming from the home page starts a new dashboard visit: Philippines first, and the guide is offered once.
    try {
        ["ricecast.places", "ricecast.reference", "ricecast.tourAsked"].forEach((k) => window.sessionStorage.removeItem(k));
    } catch (e) { /* storage blocked or unavailable */ }

    let lang = "en";
    try { lang = localStorage.getItem(LANG_KEY) === "fil" ? "fil" : "en"; } catch (e) { lang = "en"; }
    const t = (k) => (T[lang][k] !== undefined ? T[lang][k] : T.en[k]);

    /* ---------- state ---------- */
    const S = { kinds: [], series: {}, forecasts: null, metrics: null, source: "live", kind: "regular", chart: null };

    const peso = (v) => "₱" + Number(v).toFixed(2);
    const signedPeso = (v) => {
        const r = Math.round(v * 100) / 100;
        return (r > 0 ? "+" : r < 0 ? "-" : "") + "₱" + Math.abs(r).toFixed(2);
    };
    const monthText = (d) => (d ? MONTHS[lang][Number(d.slice(5, 7)) - 1] + " " + d.slice(0, 4) : "…");

    /* ---------- language ---------- */
    function applyLanguage(next) {
        lang = next === "fil" ? "fil" : "en";
        try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* storage blocked */ }
        document.documentElement.lang = lang === "fil" ? "fil" : "en";
        $$("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
        $$("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
        const label = $("#langLabel");
        if (label) label.textContent = lang === "fil" ? "Filipino" : "English";
        $$("#langMenu [data-lang]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.lang === lang)));
        $$("#kindSwitch [data-kind]").forEach((b) => { b.textContent = t("kinds")[b.dataset.kind] || b.textContent; });
        if (S.kinds.length) renderAll();
        setTopHeight();
    }

    function wireLanguageMenu() {
        const btn = $("#langBtn"), menu = $("#langMenu");
        if (!btn || !menu) return;
        const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const open = menu.hidden;
            menu.hidden = !open;
            btn.setAttribute("aria-expanded", String(open));
        });
        menu.addEventListener("click", (e) => {
            const b = e.target.closest("[data-lang]");
            if (!b) return;
            applyLanguage(b.dataset.lang);
            close();
            btn.focus();
        });
        document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target)) close(); });
        document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    }

    function wireMobileMenu() {
        const btn = $("#menuBtn"), nav = $("#siteNav");
        if (!btn || !nav) return;
        btn.addEventListener("click", () => {
            const open = !nav.classList.contains("open");
            nav.classList.toggle("open", open);
            btn.setAttribute("aria-expanded", String(open));
        });
        nav.addEventListener("click", (e) => {
            if (e.target.closest("a")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); }
        });
    }

    /* Footer: Privacy Notice, Terms of Use and Accessibility each open their own dialog on this page. */
    const LEGAL_TITLES = { privacy: "lnkPrivacy", terms: "lnkTerms", a11y: "lnkA11y" };
    function wireLegal() {
        const dialog = $("#legalDialog");
        if (!dialog || typeof dialog.showModal !== "function") return;
        $$("[data-legal]").forEach((b) => b.addEventListener("click", () => {
            const which = b.dataset.legal;
            Object.keys(LEGAL_TITLES).forEach((k) => {
                const part = document.getElementById("legal-" + k);
                if (part) part.hidden = k !== which;
            });
            const title = $("#legalTitle");
            if (title) {
                title.dataset.i18n = LEGAL_TITLES[which];
                title.textContent = t(LEGAL_TITLES[which]);
            }
            dialog.showModal();
        }));
        const close = $("#legalClose");
        if (close) close.addEventListener("click", () => dialog.close());
        dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    }

    /* Send Feedback: email if config.js has FEEDBACK_EMAIL, otherwise a GitHub issue form. */
    /* Send Feedback: a small form in a pop-up, sent straight to the team's email.
       EmailJS (EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY in config.js) uses our
       RICECAST-PH email design; otherwise Web3Forms (FEEDBACK_ACCESS_KEY). With neither, it opens
       an email draft (FEEDBACK_EMAIL) or a GitHub issue. The keys are public by design. */
    function wireFeedback() {
        const dialog = $("#fbDialog"), form = $("#fbForm"), done = $("#fbDoneDialog");
        if (!dialog || !form || typeof dialog.showModal !== "function") return;
        const t = (k) => (T[lang] && T[lang][k]) || T.en[k];
        const status = $("#fbStatusText"), send = $("#fbSendBtn");
        const say = (key, kind) => { status.textContent = key ? t(key) : ""; status.className = "fb-status " + (kind || ""); };
        const emailJs = !!(CONFIG.EMAILJS_SERVICE_ID && CONFIG.EMAILJS_TEMPLATE_ID && CONFIG.EMAILJS_PUBLIC_KEY);

        $$(".js-feedback").forEach((b) => b.addEventListener("click", () => {
            say("");
            dialog.showModal();
            $("#fbMsgBox").focus();
        }));
        $("#fbClose").addEventListener("click", () => dialog.close());
        dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

        async function deliver(topic, message, email) {
            const sentAt = new Date().toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }) + " (PHT)";
            const details = `Sent from the home page · Language: ${lang === "fil" ? "Filipino" : "English"}`;
            if (emailJs) {
                const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        service_id: CONFIG.EMAILJS_SERVICE_ID, template_id: CONFIG.EMAILJS_TEMPLATE_ID, user_id: CONFIG.EMAILJS_PUBLIC_KEY,
                        template_params: {
                            topic, message, reply_email: email || "", reply_text: email || "Not given", page: location.href, details, sent_at: sentAt,
                            site_url: location.origin + location.pathname.replace(/[^/]*$/, ""),
                            logo_url: new URL("images/logo.png", location.href).href,
                        },
                    }),
                });
                if (!res.ok) throw new Error("failed");
                return;
            }
            const res = await fetch("https://api.web3forms.com/submit", {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify({
                    access_key: CONFIG.FEEDBACK_ACCESS_KEY,
                    subject: "RICECAST-PH feedback: " + topic,
                    from_name: "RICECAST-PH website",
                    topic, message, email: email || undefined,
                    details: `${details}\nSent: ${sentAt}`,
                }),
            });
            const out = await res.json().catch(() => ({}));
            if (!res.ok || !out.success) throw new Error(out.message || "failed");
        }

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const topic = $("#fbTopicSel").value;
            const message = $("#fbMsgBox").value.trim();
            const email = $("#fbEmailBox").value.trim();
            if (!message) { say("fbEmpty", "err"); return; }
            if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say("fbBadEmail", "err"); return; }

            if (!emailJs && !CONFIG.FEEDBACK_ACCESS_KEY) {
                const subject = "RICECAST-PH feedback: " + topic;
                window.open(CONFIG.FEEDBACK_EMAIL
                    ? `mailto:${CONFIG.FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`
                    : `https://github.com/kailamee/ricecast-ph/issues/new?title=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`,
                    "_blank", "noopener");
                return;
            }

            send.disabled = true;
            say("fbSending");
            try {
                if (!$("#fbTrap").checked) await deliver(topic, message, email);   // a ticked trap means a spam robot
                form.reset();
                say("");
                dialog.close();
                if (done && typeof done.showModal === "function") { done.showModal(); $("#fbDoneOk").focus(); }
                else say("fbOk", "ok");
            } catch (err) {
                say("fbErr", "err");
            } finally {
                send.disabled = false;
            }
        });
    }

    /* FAQ: only one answer open at a time (also done by name="faq" in browsers that support it). */
    function wireFaq() {
        const items = $$("#faq details");
        items.forEach((d) => d.addEventListener("toggle", () => {
            if (d.open) items.forEach((o) => { if (o !== d) o.open = false; });
        }));
    }

    /* Height of the green bar + header, so each section fills exactly the rest of the screen. */
    function setTopHeight() {
        const top = $("#siteTop");
        if (top && top.offsetHeight) document.documentElement.style.setProperty("--top", top.offsetHeight + "px");
    }

    /* Header menu: marks the section you are reading. */
    function wireScrollSpy() {
        const links = $$("#siteNav a[href^='#']");
        if (!links.length || typeof IntersectionObserver === "undefined") return;
        const mark = (id) => links.forEach((a) => {
            if (a.getAttribute("href") === "#" + id) a.setAttribute("aria-current", "true");
            else a.removeAttribute("aria-current");
        });
        const watch = new IntersectionObserver((entries) => {
            if (window.scrollY < 120) { mark("top"); return; }
            entries.forEach((en) => { if (en.isIntersecting) mark(en.target.id); });
        }, { rootMargin: "-45% 0px -50% 0px" });
        ["features", "how", "faq"].forEach((id) => { const el = document.getElementById(id); if (el) watch.observe(el); });
        window.addEventListener("scroll", () => { if (window.scrollY < 120) mark("top"); }, { passive: true });
    }

    /* ---------- data ---------- */
    async function fetchJson(path) {
        const r = await fetch(path, { cache: "no-cache" });
        if (!r.ok) throw new Error(path + " not found");
        return r.json();
    }

    // Places removed from RICECAST-PH. Skipped even if the database still has their rows.
    const REMOVED_PLACES = ["Bohol"];

    async function fetchLive(commodityName) {
        if (!CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_ANON_KEY) throw new Error("Database configuration is missing.");
        const url = `${CONFIG.SUPABASE_URL}/rest/v1/rice_historical_prices` +
            "?select=location,price_date,price" +
            "&commodity=eq." + encodeURIComponent(commodityName) +
            "&order=price_date.asc&limit=1000";
        const r = await fetch(url, { headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${CONFIG.SUPABASE_ANON_KEY}` } });
        if (!r.ok) throw new Error("Database status " + r.status);
        const rows = await r.json();
        if (!Array.isArray(rows) || !rows.length) throw new Error("No rows for " + commodityName);
        return group(rows.filter((x) => !REMOVED_PLACES.includes(x.location))
        .map((x) => ({ place: x.location, d: String(x.price_date).slice(0, 10), p: Number(x.price) })));
    }

    function fromSaved(part) {
        const rows = [];
        Object.entries(part.locations || {}).forEach(([place, list]) =>
            list.forEach((x) => rows.push({ place, d: x.date, p: Number(x.price) })));
        return group(rows);
    }

    // { place: [{d, p}, ...], ... }, sorted, numeric prices only, no duplicates
    function group(rows) {
        const out = {}, seen = new Set();
        rows.forEach((r) => {
            const k = r.place + "|" + r.d;
            if (!r.place || !r.d || !Number.isFinite(r.p) || r.p <= 0 || seen.has(k)) return;
            seen.add(k);
            (out[r.place] = out[r.place] || []).push({ d: r.d, p: r.p });
        });
        Object.values(out).forEach((l) => l.sort((a, b) => (a.d < b.d ? -1 : 1)));
        return out;
    }

    const partFor = (file, key) => (file && file.commodities ? file.commodities[key] : (key === "regular" ? file : null));

    async function load() {
        const [prices, forecasts, metrics] = await Promise.all([
            fetchJson("data/prices.json").catch(() => null),
            fetchJson("data/forecasts.json").catch(() => null),
            fetchJson("data/model_metrics.json").catch(() => null),
        ]);
        S.forecasts = forecasts;
        S.metrics = metrics;
        S.kinds = prices && prices.commodities
            ? Object.entries(prices.commodities).map(([key, c]) => ({ key, name: c.commodity || c.psa_name }))
            : FALLBACK_KINDS;

        const results = await Promise.all(S.kinds.map(async (k) => {
            try {
                return { key: k.key, series: await fetchLive(k.name), live: true };
            } catch (e) {
                const part = partFor(prices, k.key);
                return part ? { key: k.key, series: fromSaved(part), live: false } : null;
            }
        }));

        results.filter(Boolean).forEach((r) => { S.series[r.key] = r.series; if (!r.live) S.source = "saved"; });
        S.kinds = S.kinds.filter((k) => S.series[k.key] && Object.keys(S.series[k.key]).length);
        if (!S.kinds.length) throw new Error("No price data could be loaded.");
        if (!S.series[S.kind]) S.kind = S.kinds[0].key;
    }

    /* ---------- rendering ---------- */
    function allRows() {
        const out = [];
        S.kinds.forEach((k) => Object.entries(S.series[k.key]).forEach(([place, list]) =>
            list.forEach((r) => out.push({ kind: k, place, d: r.d, p: r.p }))));
        return out;
    }

    function renderSummary() {
        const dates = allRows().map((r) => r.d).sort();
        if (!dates.length) return;
        $$(".js-latest").forEach((el) => { el.textContent = monthText(dates[dates.length - 1]); });
        $$(".js-coverage").forEach((el) => { el.textContent = `${monthText(dates[0])} ${t("to")} ${monthText(dates[dates.length - 1])}`; });
        $$(".js-records").forEach((el) => { el.textContent = dates.length.toLocaleString("en-PH"); });

        const m = S.metrics && partFor(S.metrics, "regular");
        const ph = m && m.locations && m.locations.Philippines;
        const sel = ph && ph.models.find((x) => x.model === ph.selected_model);
        const mae = $("#faqMae");
        if (mae) mae.textContent = sel ? peso(sel.mae) : "–";

        const note = $("#sourceNote");
        if (note) { note.hidden = S.source !== "saved"; note.textContent = t("savedCopy"); }
    }

    function shortModel(name) {
        if (!name) return "";
        if (/random forest/i.test(name)) return t("modelRF");
        if (/naive \(last price\)/i.test(name)) return t("modelNaive");
        return name;
    }

    function renderCard() {
        $$("#kindSwitch [data-kind]").forEach((b) => {
            const has = !!S.series[b.dataset.kind];
            b.hidden = !has;
            b.setAttribute("aria-pressed", String(b.dataset.kind === S.kind));
        });

        const series = S.series[S.kind] || {};
        const fc = partFor(S.forecasts, S.kind);
        const rows = $("#priceRows");
        if (rows) {
            rows.innerHTML = PLACES.filter((p) => series[p] && series[p].length).map((place) => {
                const list = series[place];
                const a = list[list.length - 1], b = list[list.length - 2];
                const ch = b ? a.p - b.p : 0;
                const f = fc && fc.locations && fc.locations[place];
                const h = f && f.horizons && f.horizons[0];
                const current = f && f.previous_month === a.d.slice(0, 7);
                const est = h && current
                    ? `<small>${t("estimateFor")} ${monthText(h.date)}</small><b>${peso(h.forecast)}</b><small>${shortModel(f.selected_model)}</small>`
                    : `<small>${t("noEstimate")}</small>`;
                return `<div class="price-row">
                    <div><span class="place"><span class="swatch" style="background:${colorOf(place)}"></span>${place}</span>
                    <div class="now">${peso(a.p)}</div>
                    <span class="change ${ch > 0 ? "up" : ch < 0 ? "down" : ""}">${b ? `${signedPeso(ch)} ${t("vsPrev")} ${monthText(b.d)}` : ""}</span></div>
                    <div class="est">${est}</div></div>`;
            }).join("");
        }

        renderChart(series);
    }

    function renderChart(series) {
        const canvas = $("#priceChart"), loading = $("#chart-loading");
        if (!canvas) return;
        if (typeof Chart === "undefined") {
            if (loading) loading.textContent = t("chartFail");
            return;
        }
        const months = [...new Set(PLACES.flatMap((p) => (series[p] || []).map((r) => r.d.slice(0, 7))))].sort();
        const datasets = PLACES.filter((p) => series[p]).map((p) => {
            const map = new Map(series[p].map((r) => [r.d.slice(0, 7), r.p]));
            return {
                label: p, data: months.map((m) => (map.has(m) ? map.get(m) : null)),
                borderColor: colorOf(p), backgroundColor: colorOf(p), borderWidth: 2, pointRadius: 0, tension: .25,
            };
        });
        if (S.chart) S.chart.destroy();
        S.chart = new Chart(canvas, {
            type: "line",
            data: { labels: months.map((m) => monthText(m + "-01")), datasets },
            options: {
                responsive: true, maintainAspectRatio: false, animation: false,
                interaction: { mode: "index", intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${peso(c.parsed.y)}` } },
                },
                scales: {
                    x: { grid: { display: false }, ticks: { maxTicksLimit: 5, maxRotation: 0, font: { size: 11 } } },
                    y: { grid: { color: "#E4ECE5" }, ticks: { maxTicksLimit: 4, callback: (v) => "₱" + v, font: { size: 11 } } },
                },
            },
        });
        if (loading) loading.classList.add("hidden");
    }

    function renderAll() {
        renderSummary();
        renderCard();
    }

    /* ---------- CSV of every price on the page ---------- */
    function downloadCsv() {
        const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
        const rows = allRows().sort((a, b) => (a.kind.key + a.place + a.d < b.kind.key + b.place + b.d ? -1 : 1));
        const lines = [
            ["RICECAST-PH", "Rice Price Analysis and Forecasting"],
            ["Report", "PSA Monthly Rice Retail Prices"],
            ["Unit", "PHP per kg"],
            ["Data Source", "Philippine Statistics Authority (PSA) OpenSTAT"],
            ["Generated", new Date().toLocaleString("en-PH")],
            [],
            ["Month", "Commodity", "Location", "Price (PHP per kg)"],
        ].map((r) => r.map(q).join(","));
        rows.forEach((r) => lines.push([r.d.slice(0, 7), r.kind.name, r.place, r.p.toFixed(2)].map(q).join(",")));
        const blob = new Blob(["﻿" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "RICECAST-PH_PSA_Rice_Prices.csv";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    /* ---------- start ---------- */
    wireLanguageMenu();
    wireMobileMenu();
    wireLegal();
    wireFeedback();
    wireFaq();
    wireScrollSpy();
    setTopHeight();
    window.addEventListener("resize", setTopHeight);
    applyLanguage(lang);

    const kindSwitch = $("#kindSwitch");
    if (kindSwitch) {
        kindSwitch.addEventListener("click", (e) => {
            const b = e.target.closest("[data-kind]");
            if (!b || !S.series[b.dataset.kind]) return;
            S.kind = b.dataset.kind;
            renderCard();
        });
    }

    const csvBtn = $("#csvBtn");
    if (csvBtn) csvBtn.addEventListener("click", downloadCsv);

    load().then(() => {
        renderAll();
        if (csvBtn) csvBtn.disabled = false;
    }).catch((err) => {
        console.error("RICECAST-PH home:", err);
        const loading = $("#chart-loading");
        if (loading) { loading.classList.remove("hidden"); loading.textContent = t("unavailable"); }
    });
})();
