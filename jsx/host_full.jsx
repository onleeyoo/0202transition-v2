/* 0202Transition host script (ExtendScript, ES3) - keep ASCII only */
var T0202 = (function () {
    var TPS = 254016000000;
    var snaps = {};
    var TF_NAMES = ["Transform", "\uBCC0\uD615", "\uBCC0\uD658"];
    var fxCache = {};
    var lastErr = "";
    var lastAdd = null;
    var lastReport = "";

    function mkTime(ticks) {
        var t = new Time();
        t.ticks = String(Math.round(ticks));
        return t;
    }

    function seqInfo(seq) {
        var tb = Number(seq.timebase);
        return { tpf: tb, fps: TPS / tb, w: Number(seq.frameSizeHorizontal), h: Number(seq.frameSizeVertical) };
    }

    function selectedClips(seq) {
        var out = [];
        for (var t = 0; t < seq.videoTracks.numTracks; t++) {
            var tr = seq.videoTracks[t];
            for (var c = 0; c < tr.clips.numItems; c++) {
                var cl = tr.clips[c];
                if (cl.isSelected()) out.push({ t: t, c: c, clip: cl });
            }
        }
        return out;
    }

    function selectedAudio(seq) {
        var out = [];
        for (var t = 0; t < seq.audioTracks.numTracks; t++) {
            var tr = seq.audioTracks[t];
            for (var c = 0; c < tr.clips.numItems; c++) {
                var cl = tr.clips[c];
                if (cl.isSelected()) out.push({ t: t, c: c, clip: cl });
            }
        }
        return out;
    }

    function splitList(l) {
        if (!l) return [];
        if (typeof l === "string") return l.split(",");
        var r = [];
        for (var i = 0; i < l.length; i++) r.push(String(l[i]));
        return r;
    }

    /* Some third-party plugins shadow built-in names (e.g. Film Impact "Gaussian Blur").
       ALIASES lists names to try in order; first that exists wins. */
    /* Korean UI names are best-effort (\u escapes keep this file ASCII). */
    var ALIASES = {
        "Transform": TF_NAMES,
        "Gaussian Blur": ["Gaussian Blur (Legacy)", "Gaussian Blur", "Fast Blur",
            "\uAC00\uC6B0\uC2DC\uC548 \uD750\uB9BC(\uB808\uAC70\uC2DC)", "\uAC00\uC6B0\uC2DC\uC548 \uD750\uB9BC", "\uBE60\uB978 \uD750\uB9BC"],
        "Turbulent Displace": ["Turbulent Displace", "\uB4A4\uD2C0\uAE30 \uBCC0\uC704", "\uB09C\uB958 \uBCC0\uC704", "\uB09C\uAE30\uB958 \uBCC0\uC704"],
        "Posterize Time": ["Posterize Time", "\uC2DC\uAC04 \uD3EC\uC2A4\uD130\uD654"],
        "Wave Warp": ["Wave Warp", "\uBB3C\uACB0 \uBE44\uD2C0\uAE30"],
        "Tint": ["Tint", "\uC0C9\uC870"],
        "Noise": ["Noise", "\uB178\uC774\uC988"],
        "Brightness & Contrast": ["Brightness & Contrast", "\uBC1D\uAE30 \uBC0F \uB300\uBE44"],
        "ProcAmp": ["ProcAmp", "\uBE44\uB514\uC624 \uD504\uB85C\uC138\uC2A4 \uC570\uD504"],
        "Basic 3D": ["Basic 3D", "\uAE30\uBCF8 3D"],
        "Crop": ["Crop (Legacy)", "Crop", "\uC790\uB974\uAE30(\uB808\uAC70\uC2DC)", "\uC790\uB974\uAE30 (\uB808\uAC70\uC2DC)", "\uC790\uB974\uAE30"],
        "Ramp": ["Ramp (Legacy)", "Ramp", "\uADF8\uB77C\uB514\uC5B8\uD2B8 \uB7A8\uD504(\uB808\uAC70\uC2DC)", "\uADF8\uB77C\uB514\uC5B8\uD2B8 \uB7A8\uD504 (\uB808\uAC70\uC2DC)", "\uADF8\uB77C\uB514\uC5B8\uD2B8 \uB7A8\uD504", "\uADF8\uB808\uC774\uB514\uC5B8\uD2B8 \uB7A8\uD504", "\uB7A8\uD504"],
        "Alpha Adjust": ["Alpha Adjust", "\uC54C\uD30C \uC870\uC815"],
        "Track Matte Key": ["Track Matte Key", "\uD2B8\uB799 \uB9E4\uD2B8 \uD0A4"],
        "VR Chromatic Aberrations": ["VR Chromatic Aberrations", "VR \uC0C9\uC218\uCC28"],
        "Alpha Glow": ["Alpha Glow (Legacy)", "Alpha Glow", "\uC54C\uD30C \uAD11\uC120(\uB808\uAC70\uC2DC)", "\uC54C\uD30C \uAD11\uC120 (\uB808\uAC70\uC2DC)", "\uC54C\uD30C \uAD11\uC120", "\uC54C\uD30C \uAE00\uB85C\uC6B0"]
    };

    /* 2.1.143: the exact names Korean Premiere uses (Premiere 27, Dictionaries/ko_KR). The \u names above were guesses;
       these are tried right after the English name. English Premiere never has them, so nothing changes there. */
    var KO_FX = {
        "Transform": ["\uBCC0\uD615"],
        "Gaussian Blur (Legacy)": ["\uAC00\uC6B0\uC2DC\uC548 \uD750\uB9BC(\uB808\uAC70\uC2DC)", "\uAC00\uC6B0\uC2DC\uC548 \uD750\uB9BC(\uAE30\uC874)"],
        "Gaussian Blur": ["\uAC00\uC6B0\uC2DC\uC548 \uD750\uB9BC"],
        "Fast Blur": ["\uBE60\uB978 \uD750\uB9BC"],
        "Turbulent Displace": ["\uB4A4\uD2C0\uAE30 \uBCC0\uC704"],
        "Posterize Time": ["\uC2DC\uAC04 \uD3EC\uC2A4\uD130\uD654"],
        "Wave Warp": ["\uD30C\uB3C4 \uBE44\uD2C0\uAE30"],
        "Tint": ["\uC0C9\uC870"],
        "Noise": ["\uB178\uC774\uC988"],
        "Brightness & Contrast": ["\uBA85\uB3C4 \uBC0F \uB300\uBE44"],
        "Basic 3D": ["\uAE30\uBCF8 3D"],
        "Crop (Legacy)": ["\uC790\uB974\uAE30(\uB808\uAC70\uC2DC)"],
        "Crop": ["\uC790\uB974\uAE30"],
        "Ramp (Legacy)": ["\uACBD\uC0AC(\uB808\uAC70\uC2DC)"],
        "Ramp": ["\uACBD\uC0AC"],
        "Alpha Adjust": ["\uC54C\uD30C \uC870\uC815"],
        "Track Matte Key": ["\uD2B8\uB799 \uB9E4\uD2B8 \uD0A4"],
        "VR Chromatic Aberrations": ["VR \uC0C9\uC218\uCC28"],
        "Alpha Glow (Legacy)": ["\uC54C\uD30C \uAE00\uB85C\uC6B0(\uB808\uAC70\uC2DC)"],
        "Alpha Glow": ["\uC54C\uD30C \uAE00\uB85C\uC6B0", "\uC54C\uD30C \uAD11\uC120"],
        "Spherize": ["\uAD6C\uD615\uD654"],
        "Unsharp Mask": ["\uC5B8\uC0F5 \uB9C8\uC2A4\uD06C"],
        "Black & White": ["\uD751\uBC31"],
        "Focus Blur": ["\uCD08\uC810 \uD750\uB9BC"],
        "Hue/Saturation": ["\uC0C9\uC870/\uCC44\uB3C4"],
        "Wonder Glow": ["\uC6D0\uB354 \uAE00\uB85C\uC6B0"],
        "RGB Split": ["RGB \uBD84\uD560"],
        "Vignette": ["\uBE44\uB124\uD305"],
        "Lumetri Color": ["Lumetri \uC0C9\uC0C1"],
        "Drop Shadow": ["\uADF8\uB9BC\uC790 \uD6A8\uACFC", "\uB4DC\uB86D \uC100\uB3C4"],
        "Warp Stabilizer": ["\uD754\uB4E4\uB9BC \uC548\uC815\uD654"],
        "Color Key": ["\uC0C9\uC0C1 \uD0A4"],
        "Studio Reverb": ["\uC2A4\uD29C\uB514\uC624 \uBC18\uD5A5"]
    };
    /* v3 view or not (the panel says so through setLang). Effect names in Korean / Japanese work in both views since 3.0.3 */
    function v3() { return !!$.global.T0202_V3; }
    /* 3.0.3: the same for Japanese Premiere (Dictionaries/ja_JP) */
    var JA_FX = {
        "Transform": ["\u30C8\u30E9\u30F3\u30B9\u30D5\u30A9\u30FC\u30E0"],
        "Gaussian Blur (Legacy)": ["\u30D6\u30E9\u30FC (\u30AC\u30A6\u30B9) (\u30EC\u30AC\u30B7)"],
        "Gaussian Blur": ["\u30D6\u30E9\u30FC (\u30AC\u30A6\u30B9)"],
        "Fast Blur": ["\u30D6\u30E9\u30FC(\u6ED1\u3089\u304B)"],
        "Turbulent Displace": ["\u30BF\u30FC\u30D3\u30E5\u30EC\u30F3\u30C8\u30C7\u30A3\u30B9\u30D7\u30EC\u30A4\u30B9"],
        "Posterize Time": ["\u30DD\u30B9\u30BF\u30EA\u30BC\u30FC\u30B7\u30E7\u30F3\u6642\u9593"],
        "Wave Warp": ["\u6CE2\u5F62\u30EF\u30FC\u30D7"],
        "Tint": ["\u8272\u304B\u3076\u308A\u88DC\u6B63", "\u8272\u5408\u3044"],
        "Noise": ["\u30CE\u30A4\u30BA"],
        "Brightness & Contrast": ["\u8F1D\u5EA6\uFF06\u30B3\u30F3\u30C8\u30E9\u30B9\u30C8"],
        "ProcAmp": ["\u30D7\u30ED\u30BB\u30B9\u30A2\u30F3\u30D7"],
        "Basic 3D": ["\u57FA\u672C3D"],
        "Crop (Legacy)": ["\u5207\u308A\u629C\u304D (\u30EC\u30AC\u30B7\u30FC)"],
        "Crop": ["\u30AF\u30ED\u30C3\u30D7"],
        "Ramp (Legacy)": ["\u30AB\u30FC\u30D6 (\u30EC\u30AC\u30B7\u30FC)"],
        "Alpha Adjust": ["\u30A2\u30EB\u30D5\u30A1\u30C1\u30E3\u30F3\u30CD\u30EB\u30AD\u30FC"],
        "Track Matte Key": ["\u30C8\u30E9\u30C3\u30AF\u30DE\u30C3\u30C8\u30AD\u30FC"],
        "VR Chromatic Aberrations": ["VR \u8272\u53CE\u5DEE"],
        "Alpha Glow (Legacy)": ["\u30A2\u30EB\u30D5\u30A1\u30B0\u30ED\u30FC (\u30EC\u30AC\u30B7\u30FC)"],
        "Alpha Glow": ["\u30A2\u30EB\u30D5\u30A1\u30B0\u30ED\u30FC"],
        "Spherize": ["\u7403\u9762"],
        "Unsharp Mask": ["\u30A2\u30F3\u30B7\u30E3\u30FC\u30D7\u30DE\u30B9\u30AF"],
        "Black & White": ["\u30E2\u30CE\u30AF\u30ED"],
        "Focus Blur": ["\u30D4\u30F3\u30C8\u307C\u304B\u3057"],
        "Hue/Saturation": ["\u8272\u76F8/\u5F69\u5EA6", "\u8272\u76F8 / \u5F69\u5EA6"],
        "Wonder Glow": ["\u30EF\u30F3\u30C0\u30FC\u30B0\u30ED\u30FC"],
        "RGB Split": ["RGB \u5206\u5272"],
        "Vignette": ["\u30D3\u30CD\u30C3\u30C8"],
        "Lumetri Color": ["Lumetri \u30AB\u30E9\u30FC"],
        "Drop Shadow": ["\u30C9\u30ED\u30C3\u30D7\u30B7\u30E3\u30C9\u30A6"],
        "Warp Stabilizer": ["\u30EF\u30FC\u30D7\u30B9\u30BF\u30D3\u30E9\u30A4\u30B6\u30FC", "\u30EF\u30FC\u30D7\u30B9\u30BF\u30D3\u30E9\u30A4\u30BA"],
        "Color Key": ["\u30AB\u30E9\u30FC\u30AD\u30FC"],
        "Studio Reverb": ["\u30B9\u30BF\u30B8\u30AA\u30EA\u30D0\u30FC\u30D6"]
    };
    (function () { for (var k in JA_FX) KO_FX[k] = (KO_FX.hasOwnProperty(k) ? KO_FX[k] : []).concat(JA_FX[k]); })();
    var KO_EN = {};
    (function () { for (var k in KO_FX) for (var i = 0; i < KO_FX[k].length; i++) KO_EN[KO_FX[k][i]] = k; })();
    /* Korean effect name -> the English one; any other name is returned as it is */
    function fxEn(n) { return KO_EN.hasOwnProperty(n) ? KO_EN[n] : n; }
    function fxAliases(name) {
        var a = ALIASES[name] || [name], out = [], i, j;
        for (i = 0; i < a.length; i++) {
            out.push(a[i]);
            var ko = KO_FX.hasOwnProperty(a[i]) ? KO_FX[a[i]] : [];
            for (j = 0; j < ko.length; j++) out.push(ko[j]);
        }
        /* names this Premiere really lists come first: a localized Premiere can answer an English name with a dud */
        var list = fxListed(), yes = [], no = [];
        for (i = 0; i < out.length; i++) (list[out[i]] === 1 ? yes : no).push(out[i]);
        return yes.concat(no);
    }
    var fxListCache = null;
    function fxListed() {
        if (fxListCache) return fxListCache;
        var o = {}, l = [], n = 0;
        try { l = splitList(qe.project.getVideoEffectList()); } catch (e) {}
        for (var i = 0; i < l.length; i++) { o[l[i]] = 1; n++; }
        if (n) fxListCache = o;
        return o;
    }

    /* parameter index fallback when display names are localized */
    var PIDX = {
        "Turbulent Displace": { "Amount": 1, "Size": 2, "Offset (Turbulence)": 3, "Complexity": 4, "Evolution": 5, "Cycle Evolution": 7, "Cycle (in Revolutions)": 8, "Random Seed": 9 },
        "Posterize Time": { "Frame Rate": 0 },
        "Wave Warp": { "Wave Type": 0, "Wave Height": 1, "Wave Width": 2, "Direction": 3, "Wave Speed": 4, "Pinning": 5, "Phase": 6 },
        "Tint": { "Map Black To": 0, "Map White To": 1, "Amount to Tint": 2 },
        "Brightness & Contrast": { "Brightness": 0, "Contrast": 1 },
        "Gaussian Blur": { "Blurriness": 0, "Blur Dimensions": 1, "Repeat Edge Pixels": 2 },
        "Noise": { "Amount of Noise": 0, "Noise Type": 1, "Clipping": 2 },
        "ProcAmp": { "Brightness": 0, "Contrast": 1, "Hue": 2, "Saturation": 3 },
        "Basic 3D": { "Swivel": 0, "Tilt": 1, "Distance to Image": 2 },
        "Crop": { "Left": 0, "Top": 1, "Right": 2, "Bottom": 3, "Zoom": 4, "Edge Feather": 5 },
        "Ramp": { "Start of Ramp": 0, "Start Color": 1, "End of Ramp": 2, "End Color": 3, "Ramp Shape": 4 },
        "Alpha Adjust": { "Opacity": 0, "Ignore Alpha": 1, "Invert Alpha": 2, "Mask Only": 3 },
        "Track Matte Key": { "Matte": 0, "Composite Using": 1, "Reverse": 2 },
        "VR Chromatic Aberrations": { "Aberration (Red)": 5, "Aberration (Green)": 6, "Aberration (Blue)": 7 },
        "Alpha Glow": { "Glow": 0, "Brightness": 1, "Start Color": 2, "End Color": 3, "Use End Color": 4, "Fade Out": 5 }
    };

    function getVideoFx(name) {
        if (fxCache[name]) return fxCache[name];
        var names = fxAliases(name), e = null, i;
        for (i = 0; i < names.length && !e; i++) {
            try { e = qe.project.getVideoEffectByName(names[i]); } catch (x) { e = null; }
        }
        if (!e) e = scanFx(name);
        if (e) fxCache[name] = e; else lastErr = "fx:" + name;
        return e;
    }

    /* loose patterns to find an effect in a localized effect list */
    var SCAN = {
        "Transform": [/^transform$/i, /^\uBCC0\uD615$/, /^\uBCC0\uD658$/, /^\uD2B8\uB79C\uC2A4\uD3FC$/, /\uBCC0\uD615/, /transform/i],
        "Turbulent Displace": [/turbulent displace/i, /\uB4A4\uD2C0\uAE30/, /\uB09C\uB958/, /\uB09C\uAE30\uB958/],
        "Posterize Time": [/posterize time/i, /\uC2DC\uAC04.*\uD3EC\uC2A4\uD130/, /\uD3EC\uC2A4\uD130.*\uC2DC\uAC04/],
        "Wave Warp": [/wave warp/i, /\uBB3C\uACB0/, /\uD30C\uB3C4/],
        "Tint": [/^tint$/i, /^\uC0C9\uC870$/],
        "Brightness & Contrast": [/brightness/i, /\uBC1D\uAE30/],
        "Gaussian Blur": [/gaussian/i, /\uAC00\uC6B0\uC2DC\uC548/],
        "ProcAmp": [/procamp/i, /\uD504\uB85C\uC138\uC2A4 \uC570\uD504/],
        "Basic 3D": [/^basic 3d$/i, /\uAE30\uBCF8 3D/],
        "Crop": [/^crop$/i, /^\uC790\uB974\uAE30$/, /^crop \(/i, /^\uC790\uB974\uAE30\s*\(/],
        "Ramp": [/^ramp$/i, /^ramp \(/i, /\uB7A8\uD504/],
        "Alpha Adjust": [/alpha adjust/i, /\uC54C\uD30C \uC870\uC815/],
        "Track Matte Key": [/track matte/i, /\uD2B8\uB799 \uB9E4\uD2B8/],
        "VR Chromatic Aberrations": [/chromatic aberration/i, /\uC0C9\s*\uC218\uCC28/, /chromatic/i],
        "Alpha Glow": [/alpha glow/i, /\uC54C\uD30C \uAD11/, /\uC54C\uD30C \uAE00\uB85C/]
    };
    /* matchName each effect must have once added (null = don't check) */
    var EXPECT = {
        "Transform": /^AE\.ADBE Geometry2?$/,
        "Turbulent Displace": /Turbulent Displace/,
        "Posterize Time": /Posterize Time/,
        "Wave Warp": /Wave Warp/,
        "Tint": /^AE\.ADBE Tint$/,
        "Brightness & Contrast": /Brightness/,
        "Gaussian Blur": /Gaussian Blur|Fast Blur/,
        "Crop": /Crop/i,
        "Ramp": /Ramp/,
        "Track Matte Key": /Track Matte/,
        "VR Chromatic Aberrations": /Chromatic/i,
        "Alpha Glow": /Alpha Glow|Glow/,
        "Basic 3D": /Basic 3D/
    };
    var EXPECT3 = {
        "Spherize": /Spherize/,
        "Unsharp Mask": /Unsharp/,
        "Black & White": /Black & White/,
        "Focus Blur": /Focus_Blur/,
        "Hue/Saturation": /Hue_Saturation/,
        "Wonder Glow": /Wonder_Glow/,
        "RGB Split": /RGB_Split/,
        "Lumetri Color": /Lumetri/
    };
    (function () { for (var k in EXPECT3) EXPECT[k] = EXPECT3[k]; })();
    var fxOk = {};
    function scanFx(name) {
        var n = scanNames(name);
        for (var i = 0; i < n.length; i++) { var e = null; try { e = qe.project.getVideoEffectByName(n[i]); } catch (x) {} if (e) return e; }
        return null;
    }
    function scanNames(name) {
        var pats = SCAN[name], out = [];
        if (!pats) return out;
        var list = [];
        try { list = splitList(qe.project.getVideoEffectList()); } catch (x) { return out; }
        for (var i = 0; i < pats.length; i++) {
            for (var j = 0; j < list.length; j++) {
                if (!pats[i].test(list[j]) || /^VR /.test(list[j])) continue;
                var dup = false;
                for (var k = 0; k < out.length; k++) if (out[k] === list[j]) dup = true;
                if (!dup) out.push(list[j]);
            }
        }
        return out;
    }
    function fxNames(name) {
        var r = [], a = (fxOk[name] ? [fxOk[name]] : []).concat(fxAliases(name), scanNames(name));
        for (var i = 0; i < a.length; i++) {
            var dup = false;
            for (var k = 0; k < r.length; k++) if (r[k] === a[i]) dup = true;
            if (!dup) r.push(a[i]);
        }
        return r;
    }
    /* Add an effect and make sure it really landed (localized Premiere can hand back a dud
       object for the English name). Tries every candidate name until the expected effect appears. */
    /* components of the clip whose matchName fits `rx` */
    function compsMatching(seq, ref, rx) {
        var out = [];
        try { var cs = seq.videoTracks[ref.t].clips[ref.c].components; for (var i = 0; i < cs.numItems; i++) if (rx.test(cs[i].matchName)) out.push(cs[i]); } catch (e) {}
        return out;
    }
    function addFxVerified(seq, ref, info, qs, name) {
        var names = fxNames(name), tried = [], rx = EXPECT[name];
        var had = rx ? compsMatching(seq, ref, rx).length : 0;
        for (var i = 0; i < names.length && i < 8; i++) {
            var obj = null;
            try { obj = qe.project.getVideoEffectByName(names[i]); } catch (x) {}
            if (!obj) continue;
            var comp = null;
            try { comp = addVideoFxTo(seq, ref, info, qs, obj); } catch (x2) { comp = null; }
            /* the effect may have landed even when we picked the wrong component (or none):
               if there is one more of it than before, use that one instead of adding it again */
            if (rx && (!comp || !rx.test(comp.matchName))) {
                var now = compsMatching(seq, ref, rx);
                if (now.length > had) {
                    var pick = null;
                    for (var q = now.length - 1; q >= 0 && !pick; q--) if (isFresh(now[q])) pick = now[q];
                    if (!pick) pick = now[now.length - 1];
                    fxOk[name] = names[i];
                    return pick;
                }
            }
            if (!comp) { tried.push(names[i] + ":none"); continue; }
            if (EXPECT[name] && !EXPECT[name].test(comp.matchName)) {
                tried.push(names[i] + ":" + comp.matchName);
                try { lastAdd.qi.getComponentAt(lastAdd.idx).remove(); } catch (x3) {}
                continue;
            }
            fxOk[name] = names[i];
            return comp;
        }
        lastErr = "fx " + name + " [" + tried.join(", ") + "] " + lastErr;
        return null;
    }

    function getAudioFx(name) {
        var a = [name].concat(KO_FX.hasOwnProperty(name) ? KO_FX[name] : []);
        for (var i = 0; i < a.length; i++) { var e = null; try { e = qe.project.getAudioEffectByName(a[i]); } catch (x) {} if (e) return e; }
        return null;
    }

    function qeTicks(it) {
        try { return Number(it.start.ticks); } catch (e) {}
        try { return Number(it.start.secs) * TPS; } catch (e2) {}
        return NaN;
    }

    /* QE items that may correspond to a DOM clip, best guess first.
       QE lists Empty gaps (and sometimes other item types) between clips, so try several strategies. */
    function qeCandidates(qt, c, clip, tpf) {
        var out = [], seen = [];
        if (!qt) return out;
        var cs = Number(clip.start.ticks), items = [], i, it;
        for (i = 0; i < qt.numItems; i++) {
            it = qt.getItemAt(i);
            if (!it || it.type === "Empty") continue;
            items.push({ it: it, st: qeTicks(it), clip: it.type === "Clip" });
        }
        /* QE hands out a new wrapper object on every call, so dedupe by list position, not by object:
           otherwise the same clip shows up 2-3 times and a slow add got retried onto it (duplicate Transforms) */
        function add(idx) {
            for (var k = 0; k < seen.length; k++) if (seen[k] === idx) return;
            seen.push(idx); out.push(items[idx].it);
        }
        for (i = 0; i < items.length; i++) if (!isNaN(items[i].st) && Math.abs(items[i].st - cs) < tpf / 2 && items[i].it.name === clip.name) add(i);
        for (i = 0; i < items.length; i++) if (!isNaN(items[i].st) && Math.abs(items[i].st - cs) < tpf / 2) add(i);
        var ci = 0;
        for (i = 0; i < items.length; i++) { if (!items[i].clip) continue; if (ci === c) add(i); ci++; }
        if (c < items.length) add(c);
        return out;
    }

    function qeItemFor(qt, c, clip, tpf) {
        var l = qeCandidates(qt, c, clip, tpf);
        return l.length ? l[0] : null;
    }

    function qeNames(qi) {
        var r = [];
        try { for (var k = 0; k < qi.numComponents; k++) r.push(qi.getComponentAt(k).name); } catch (e) {}
        return r;
    }

    /* if an effect landed on the wrong QE item, take it off again */
    function undoOn(qi, before) {
        try {
            var n = qi.numComponents;
            if (n <= before.length) return;
            for (var k = 0; k < n; k++) {
                if (k >= before.length || qi.getComponentAt(k).name !== before[k]) { qi.getComponentAt(k).remove(); return; }
            }
        } catch (e) {}
    }

    function isTF(m) { return m === "AE.ADBE Geometry" || m === "AE.ADBE Geometry2"; }

    /* cheap signature (name + param count). Only when the new effect lands among identical neighbours
       (e.g. a 2nd Transform) do we look deeper - and then only isTimeVarying(), which is cheap. */
    function compSig(clip) {
        var r = [], comps = clip.components;
        for (var i = 0; i < comps.numItems; i++) r.push(comps[i].matchName + "#" + comps[i].properties.numItems);
        return r;
    }
    function isFresh(c) {
        try {
            var n = Math.min(c.properties.numItems, 12);
            for (var j = 0; j < n; j++) { try { if (c.properties[j].isTimeVarying()) return false; } catch (e1) {} }
        } catch (e) {}
        return true;
    }
    function findNewComp(comps, before) {
        var after = compSig({ components: comps }), i;
        for (i = 0; i < before.length; i++) if (before[i] !== after[i]) break;
        /* block of identical signatures around the split point: the new one is in there */
        var sig = after[i], lo = i, hi = i;
        while (lo > 0 && after[lo - 1] === sig) lo--;
        while (hi + 1 < after.length && after[hi + 1] === sig) hi++;
        if (lo === hi) return i;
        var pick = -1;
        for (var k = hi; k >= lo; k--) if (isFresh(comps[k])) { pick = k; break; }
        return pick >= 0 ? pick : i;
    }

    /* Adds an effect through QE and returns the NEW component.
       QE inserts new effects at the top of the stack, so find it by diffing the component list. */
    function addVideoFxTo(seq, ref, info, qs, fxObj) {
        var clip = seq.videoTracks[ref.t].clips[ref.c];
        var before = compSig(clip);
        var cands = qeCandidates(qs.getVideoTrackAt(ref.t), ref.c, clip, info.tpf);
        if (!cands.length) { lastErr = "qe:V" + (ref.t + 1) + "#" + ref.c; return null; }
        var notes = [];
        for (var ci = 0; ci < cands.length && ci < 4; ci++) {
            var qi = cands[ci], qb = qeNames(qi);
            try { qi.addVideoEffect(fxObj); } catch (ae) { notes.push("add" + ci + ":" + ae); continue; }
            /* slower machines: the DOM can lag behind QE. Wait for the new component before calling this a miss,
               or the effect would be added again on the next candidate */
            var comps = null;
            for (var wt = 0; wt < 20; wt++) {
                clip = seq.videoTracks[ref.t].clips[ref.c];
                comps = clip.components;
                if (comps.numItems > before.length) break;
                var qn = -1; try { qn = qi.numComponents; } catch (eq) {}
                if (wt >= 8 && qn >= 0 && qn <= qb.length) break;   /* QE says nothing landed here either */
                $.sleep(60);
            }
            if (comps.numItems > before.length) {
                var ni = findNewComp(comps, before);
                if (ni >= 0 && ni < comps.numItems) { lastAdd = { qi: qi, idx: ni }; return comps[ni]; }
                lastAdd = { qi: qi, idx: comps.numItems - 1 };
                return comps[comps.numItems - 1];
            }
            notes.push("c" + ci + ":" + qi.name + "@" + qeTicks(qi) + " " + qb.length + ">" + qi.numComponents);
            undoOn(qi, qb);
        }
        lastErr = "nocomp:" + before.length + " start " + clip.start.ticks + " | " + notes.join(" ; ");
        return null;
    }

    /* English effect / value names on a localized Premiere (the panel's effect controls picks values by these).
       Values are told by their position, which is the same in every language. ASCII names pass through untouched. */
    var CANON = [
        [/^AE\.ADBE Geometry2?$/, "Transform", ["Anchor Point", "Position", "Uniform Scale", "Scale Height", "Scale Width", "Skew", "Skew Axis", "Rotation", "Opacity", null, "Shutter Angle", "Sampling"]],
        [/^AE\.ADBE Motion$/, "Motion", ["Position", "Scale", "Scale Width", "Uniform Scale", "Rotation", "Anchor Point"]],
        [/^AE\.ADBE Opacity$/, "Opacity", ["Opacity"]]
    ];
    function nonAscii(s) { return /[^\x00-\x7F]/.test(s); }
    function canonOf(comp) {
        var m = String(comp.matchName), i, k;
        for (i = 0; i < CANON.length; i++) if (CANON[i][0].test(m)) return { n: CANON[i][1], p: CANON[i][2] };
        for (k in PIDX) {
            if (!EXPECT[k] || !EXPECT[k].test(m) || /Impact/.test(m)) continue;
            var a = [];
            for (var x in PIDX[k]) a[PIDX[k][x]] = x;
            return { n: k, p: a };
        }
        var d = fxEn(String(comp.displayName)).replace(/ \(Legacy\)$/, "");
        if (PIDX.hasOwnProperty(d) && !/Impact/.test(m)) { var b = []; for (var y in PIDX[d]) b[PIDX[d][y]] = y; return { n: d, p: b }; }
        return null;
    }
    function compEn(comp, cn) { var n = String(comp.displayName); return nonAscii(n) ? (KO_EN.hasOwnProperty(n) ? KO_EN[n] : cn ? cn.n : n) : n; }
    function propEn(name, j, cn) { return nonAscii(name) && cn && cn.p[j] ? cn.p[j] : name; }

    function prmByName(comp, name, fxName) {
        var p = comp.properties;
        for (var i = 0; i < p.numItems; i++) if (p[i].displayName === name) return p[i];
        var map = PIDX[fxName];
        if (map && map[name] !== undefined && map[name] < p.numItems) return p[map[name]];
        return null;
    }

    /* one-line summary of what landed on a clip, for diag() */
    function report(ref, clip, tg) {
        try {
            var c = clip, cm = [];
            for (var i = 0; i < c.components.numItems; i++) cm.push(c.components[i].matchName.replace("AE.ADBE ", ""));
            var r = "V" + (ref.t + 1) + "#" + ref.c + " " + c.name + " in=" + c.inPoint.seconds.toFixed(2) + " st=" + c.start.seconds.toFixed(2) +
                " spd=" + (c.getSpeed ? c.getSpeed() : "?") + " comps=" + cm.join("/");
            if (tg) {
                var nm = ["scale", "pos", "rot", "op", "sw"];
                for (var j = 0; j < nm.length; j++) {
                    var k = null; try { k = tg[nm[j]].getKeys(); } catch (e) {}
                    if (k && k.length) r += " " + nm[j] + ":" + k.length + "@" + k[0].seconds.toFixed(2) + "~" + k[k.length - 1].seconds.toFixed(2);
                }
            }
            lastReport += r + " || ";
        } catch (e2) { lastReport += "report err " + e2 + " || "; }
    }

    function motionPos(clip) {
        for (var i = 0; i < clip.components.numItems; i++) {
            if (clip.components[i].matchName === "AE.ADBE Motion") { var v = clip.components[i].properties[0].getValue(); return [Number(v[0]), Number(v[1])]; }
        }
        return [0.5, 0.5];
    }
    function fixMatteShift(seq, ref, info, qs) {
        var me = seq.videoTracks[ref.t].clips[ref.c], mp = motionPos(me), dx = mp[0] - 0.5, dy = mp[1] - 0.5;
        if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return;
        var tb = seq.videoTracks[ref.t - 1]; if (!tb) return;
        var ms = Number(me.start.ticks), cb = -1;
        for (var c = 0; c < tb.clips.numItems; c++) {
            var o = tb.clips[c];
            if (Number(o.start.ticks) <= ms + info.tpf / 2 && Number(o.end.ticks) > ms) { cb = c; break; }
        }
        if (cb < 0) return;
        var mc = tb.clips[cb], want = [0.5 - dx, 0.5 - dy];
        for (var i = 0; i < mc.components.numItems; i++) {   /* already compensated (effect applied twice) */
            if (!isTF(mc.components[i].matchName)) continue;
            var tt0 = transformTargets(mc.components[i]);
            try { var pv = tt0.pos.getValue(); if (Math.abs(pv[0] - want[0]) < 1e-4 && Math.abs(pv[1] - want[1]) < 1e-4) return; } catch (e0) {}
        }
        var comp = addFxVerified(seq, { t: ref.t - 1, c: cb, clip: mc }, info, qs, "Transform");
        if (!comp) return;
        var tt = transformTargets(comp);
        tt.pos.setValue(want, 1);
    }
    function transformTargets(comp) {
        var p = comp.properties;
        return { anchor: p[0], pos: p[1], uni: p[2], scale: p[3], sw: p[4], rot: p[7], op: p[8], useComp: p[9], shutter: p[10], sampling: p[11] };
    }

    /* key time = (inPoint + dt) * speed: inPoint comes back divided by the clip speed, keys are in media time (measured 2026-12-29) */
    function keySpd(clip) { var s = 1; if (v3()) { try { s = Math.abs(Number(clip.getSpeed())) || 1; } catch (e) {} } return s; }
    function setKeys(prm, keys) {
        if (!prm || !keys || !keys.length) return;
        try { prm.setTimeVarying(true); } catch (e) {}
        for (var i = 0; i < keys.length; i++) {
            var t = mkTime(keys[i][0]);
            prm.addKey(t);
            prm.setValueAtKey(t, keys[i][1], i === keys.length - 1 ? 1 : 0);
            try { prm.setInterpolationTypeAtKey(t, 0, i === keys.length - 1 ? 1 : 0); } catch (e2) {}
        }
    }

    /* hold keys from t0 to t1 (sequence ticks), n per second, value = rate * seconds */
    function stepKeys(prm, t0, t1, rate, n, toSrc) {
        try { prm.setTimeVarying(true); } catch (e) {}
        var dt = TPS / n, cnt = Math.max(1, Math.ceil((t1 - t0) / dt)), i, t, tk;
        if (cnt > 1200) cnt = 1200;
        for (i = 0; i <= cnt; i++) {
            tk = Math.min(t0 + i * dt, t1);
            t = mkTime(toSrc(tk));
            prm.addKey(t);
            prm.setValueAtKey(t, Math.round(rate * (tk - t0) / TPS * 100) / 100, 0);
            try { prm.setInterpolationTypeAtKey(t, 4, i === cnt ? 1 : 0); } catch (e2) {}
            if (tk >= t1) break;
        }
    }

    /* repeat a [[f,...]] pattern of length P (frames) until F frames */
    function loopArr(arr, P, F) {
        if (!arr) return arr;
        var out = [];
        for (var r = 0; r * P <= F; r++) {
            for (var i = 0; i < arr.length; i++) {
                if (r > 0 && arr[i][0] === 0) continue;
                var f = arr[i][0] + r * P;
                if (f > F) break;
                var k = arr[i].slice(0); k[0] = f; out.push(k);
            }
        }
        return out;
    }

    /* p: see presets.js. Uses a NEW Transform effect for all motion; never touches Motion / Opacity. */
    /* fill-up helper: render each selected clip ALONE (other video tracks muted) to a PNG so the panel can find
       the rows the text occupies. Track mute states and the playhead are always restored. */
    function measureClips(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        app.enableQE();
        var qs = qe.project.getActiveSequence();
        var info = seqInfo(seq);
        var dir = tmpDir();
        var nT = seq.videoTracks.numTracks, prevMute = [], i, k;
        for (i = 0; i < nT; i++) { try { prevMute.push(seq.videoTracks[i].isMuted()); } catch (e0) { prevMute.push(false); } }
        var ph = seq.getPlayerPosition().ticks, out = [], stamp = new Date().getTime();
        try {
            for (k = 0; k < sel.length; k++) {
                var cl = sel[k].clip, cs = Number(cl.start.ticks), ce = Number(cl.end.ticks);
                /* only graphics/text need measuring: plain video uses the full frame, no frame export at all */
                var gfx = false;
                for (var gj = 0; gj < cl.components.numItems; gj++) { if (/Graphic Group|ADBE Text/.test(cl.components[gj].matchName)) { gfx = true; break; } }
                if (!gfx) { out.push(""); continue; }
                var t = (o && o.anchor === "playhead" && Number(ph) >= cs && Number(ph) < ce) ? Number(ph) : cs + Math.round((ce - cs) / 2 / info.tpf) * info.tpf;
                for (i = 0; i < nT; i++) { try { seq.videoTracks[i].setMute(i === sel[k].t ? 0 : 1); } catch (e1) {} }
                seq.setPlayerPosition(String(t));
                out.push(exportFrame(qs, dir.fsName + SEP + "band_" + stamp + "_" + k));   /* waits for the file, so the mute state is still right */
            }
        } finally {
            for (i = 0; i < nT; i++) { try { seq.videoTracks[i].setMute(prevMute[i] ? 1 : 0); } catch (e3) {} }
            try { seq.setPlayerPosition(String(ph)); } catch (e4) {}
        }
        return "OK|" + info.h + "|" + out.join(";");
    }

    /* wave fill needs original text + a matte copy BELOW the selected layer (Premiere hides the matte track).
       returns how many graphic/text clips overlap the selected clip on lower tracks */
    function matteLayers() {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var worst = 99;
        for (var k = 0; k < sel.length; k++) {
            var cl = sel[k].clip, cs = Number(cl.start.ticks), ce = Number(cl.end.ticks), n = 0;
            for (var t = 0; t < sel[k].t; t++) {
                var tr = seq.videoTracks[t];
                for (var c = 0; c < tr.clips.numItems; c++) {
                    var o = tr.clips[c];
                    if (Number(o.end.ticks) <= cs || Number(o.start.ticks) >= ce) continue;
                    var gfx = false;
                    for (var j = 0; j < o.components.numItems; j++) { if (/Graphic Group|ADBE Text/.test(o.components[j].matchName)) { gfx = true; break; } }
                    if (gfx) n++;
                }
            }
            if (n < worst) worst = n;
        }
        return "OK|" + worst;
    }

    /* current composite frame at the playhead -> PNG (for picking a zoom centre in the panel) */
    /* frame export that also works on Windows: native path separator, and don't trust the return value
       (Windows Premiere returns nothing even when the PNG is written) - wait for the file instead. */
    var SEP = ($.os && /windows/i.test($.os)) ? "\\" : "/";
    /* Windows: a temp path with a Korean user name or an 8.3 short name ("~") is where Premiere's frame export
       silently writes nothing -> use C:\\Users\\Public instead */
    function safeBase() {
        var t = Folder.temp.fsName;
        if (SEP === "\\" && /[^\x00-\x7F]|~/.test(t)) {
            var pub = $.getenv("PUBLIC") || "C:\\Users\\Public";
            var pf = new Folder(pub);
            if (pf.exists && !/[^\x00-\x7F]/.test(pf.fsName)) return pf.fsName;
        }
        return t;
    }
    function tmpDir() {
        var dir = new Folder(safeBase() + SEP + "0202Transition");
        if (!dir.exists) dir.create();
        return dir;
    }
    function exportFrame(qs, base) {
        var threw = false;
        try { qs.exportFramePNG(qs.CTI.timecode, base); } catch (e) { threw = true; }
        var png = new File(base + ".png");
        for (var w = 0; w < 80 && !png.exists; w++) $.sleep(50);   /* up to 4s */
        if (png.exists) return png.fsName;
        return threw ? "" : base + ".png";   /* not there yet: let the panel keep polling */
    }
    /* delete every frame/band PNG left in our temp folder (also run each time the panel loads) */
    function cleanTmp() {
        var n = 0;
        try { var dir = tmpDir(), old = dir.getFiles(function (x) { return x instanceof File && /^(frame|band)_.*\.png$/i.test(x.name); });
            for (var j = 0; j < old.length; j++) { try { if (old[j].remove()) n++; } catch (eR) {} } } catch (eL) {}
        return "OK|" + n;
    }
    function grabFrame() {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        app.enableQE();
        var qs = qe.project.getActiveSequence();
        var dir = tmpDir();
        /* leftovers from earlier grabs / text-band measurements never pile up */
        cleanTmp();
        var got = exportFrame(qs, dir.fsName + SEP + "frame_" + new Date().getTime());
        if (!got) return "ERR|frame";
        return "OK|" + seq.frameSizeHorizontal + "|" + seq.frameSizeVertical + "|" + got;
    }
    /* reset: remove every effect type this panel adds (Transform, blur, crop, warp, colour ...) from the selected
       video clips. Motion / Opacity / Time Remapping / text and user effects like Lumetri are left alone.
       DOM components can't be removed, so match by display name on the QE item and remove there (last to first). */
    var RESET_RX = /Geometry|Gaussian Blur|Fast Blur|Turbulent|Posterize|Wave Warp|Tint|Brightness|ProcAmp|Crop|Ramp|Alpha Adjust|Track Matte|Alpha Glow|Chromatic|Basic 3D/i;
    function resetFx() {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        app.enableQE();
        var qs = qe.project.getActiveSequence(), info = seqInfo(seq), clips = 0, removed = 0;
        for (var s = 0; s < sel.length; s++) {
            var clip = sel[s].clip, comps = clip.components, names = {}, any = false;
            for (var i = 0; i < comps.numItems; i++) {
                var m = String(comps[i].matchName);
                if (/AE\.ADBE (Motion|Opacity)$/.test(m) || !RESET_RX.test(m)) continue;
                var dnm = fxEn(comps[i].displayName); names[dnm] = (names[dnm] || 0) + 1; any = true;
            }
            if (!any) continue;
            var qi = null;
            try { qi = qeItemFor(qs.getVideoTrackAt(sel[s].t), sel[s].c, clip, info.tpf); } catch (e) { qi = null; }
            if (!qi) continue;
            var got = 0;
            for (var k = qi.numComponents - 1; k >= 0; k--) {
                var qc = null; try { qc = qi.getComponentAt(k); } catch (e2) { qc = null; }
                if (!qc) continue;
                var qnm = fxEn(qc.name); if (!names[qnm]) continue;
                try { qc.remove(); names[qnm]--; got++; } catch (e3) {}
            }
            if (got) { clips++; removed += got; }
        }
        return "OK|" + clips + "|" + removed;
    }
    /* jjang 2026-12-26 "각 효과 앞에 x": remove only the given components (DOM indices) of the selected clip.
       QE has its own list: match each by name and its n-th occurrence among same-named components. */
    function fxDel(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length || sel[0].clip.nodeId !== o.id) return "ERR|nosel";
        var clip = sel[0].clip, comps = clip.components, want = [], i, k;
        for (k = 0; k < (o.idx || []).length; k++) {
            var di = Number(o.idx[k]), c = comps[di]; if (!c) continue;
            if (/AE\.ADBE (Motion|Opacity)$/.test(String(c.matchName))) continue;
            var n = fxEn(String(c.displayName)), occ = 0;
            for (i = 0; i < di; i++) if (fxEn(String(comps[i].displayName)) === n) occ++;
            want.push({ n: n, occ: occ });
        }
        if (!want.length) return "ERR|nofx";
        app.enableQE();
        var info = seqInfo(seq), qi = null;
        try { qi = qeItemFor(qe.project.getActiveSequence().getVideoTrackAt(sel[0].t), sel[0].c, clip, info.tpf); } catch (e) { qi = null; }
        if (!qi) return "ERR|qe";
        var hits = [];
        var seen = {};
        for (k = 0; k < qi.numComponents; k++) {
            var qc = null; try { qc = qi.getComponentAt(k); } catch (e2) { qc = null; }
            if (!qc) continue;
            var nm = fxEn(String(qc.name)), oc = seen[nm] || 0; seen[nm] = oc + 1;
            for (i = 0; i < want.length; i++) if (want[i].n === nm && want[i].occ === oc) hits.push(k);
        }
        var got = 0;
        for (k = hits.length - 1; k >= 0; k--) { try { qi.getComponentAt(hits[k]).remove(); got++; } catch (e3) {} }
        return "OK|" + got;
    }
    /* node ids of the selected video clips (the panel remembers which preset went on which clip) */
    function selIds() {
        var seq = app.project.activeSequence;
        if (!seq) return "[]";
        var sel = selectedClips(seq), o = [];
        for (var i = 0; i < sel.length; i++) o.push('"' + sel[i].clip.nodeId + '"');
        return "[" + o.join(",") + "]";
    }
    /* effects on the first selected clip, for the panel's effect settings. Opacity / Motion only show their keyframed values.
       A keyframed number is shown as its peak (the key farthest from the first one); setting it scales every key around the first. */
    function fxKeyPeak(p) {
        var ks = p.getKeys(); if (!ks || !ks.length) return null;
        var base = Number(p.getValueAtKey(ks[0])), peak = base, pd = 0, vals = [];
        for (var k = 0; k < ks.length; k++) { var v = Number(p.getValueAtKey(ks[k])); vals.push(v); var d = Math.abs(v - base); if (d > pd) { pd = d; peak = v; } }
        return { ks: ks, base: base, peak: peak, vals: vals };
    }
    /* looping moves (둥실둥실, 동공지진) swing around a rest point: Position around the anchor, Rotation around 0.
       Position swing is in px on a 1080 frame, like presets.js. n = how many keys to look at */
    function loopSwing(c, p, seq, n) {
        var ks = p.getKeys(); if (!ks || ks.length < 2) return null;
        var v0 = p.getValueAtKey(ks[0]), two = typeof v0 !== "number", inf = seqInfo(seq), pxK = Math.min(inf.w, inf.h) / 1080, an = [0, 0], o = [], am = 0;
        if (two) { if (!isTF(c.matchName)) return null; an = c.properties[0].getValue(); an = [Number(an[0]), Number(an[1])]; }
        for (var k = 0; k < ks.length && k < n; k++) {
            var v = p.getValueAtKey(ks[k]);
            var x = two ? [(Number(v[0]) - an[0]) * inf.w / pxK, (Number(v[1]) - an[1]) * inf.h / pxK] : [Number(v), 0];
            o.push(x); am = Math.max(am, Math.sqrt(x[0] * x[0] + x[1] * x[1]));
        }
        return { ks: ks, two: two, an: an, o: o, am: am, w: inf.w / pxK, h: inf.h / pxK };
    }
    /* can a curve go on these keys? numbers (or x, y) that change from one key to another (2027-01-01) */
    function keysMove(p, ks) {
        var a = p.getValueAtKey(ks[0]);
        if (typeof a === "boolean" || lerp(a, a, 0.5) === null) return false;
        for (var k = 1; k < ks.length; k++) if (!same(a, p.getValueAtKey(ks[k]))) return true;
        return false;
    }
    function fxSel() {
        var seq = app.project.activeSequence;
        if (!seq) return "{}";
        var sel = selectedClips(seq);
        if (!sel.length) return "{}";
        var clip = sel[0].clip, out = [];
        for (var i = 0; i < clip.components.numItems; i++) {
            var c = clip.components[i], mn = String(c.matchName);
            if (/ADBE Time Remapping/i.test(mn)) continue;
            var intrinsic = /ADBE Opacity|ADBE Motion/i.test(mn);
            var ps = [], kn = [], ck = [], k0 = Infinity, k1 = -Infinity, kc = 0, cn = canonOf(c);
            for (var j = 0; j < c.properties.numItems; j++) {
                var p = c.properties[j], nm = String(p.displayName || "");
                if (!nm || nm.charAt(0) === "_" || /Error occurred/i.test(nm)) continue;
                nm = propEn(nm, j, cn);
                var kf = false; try { kf = p.isTimeVarying(); } catch (eK) {}
                if (kf) { try { var kk = p.getKeys(); if (kk && kk.length > 1) { kn.push(q(nm)); kc = Math.max(kc, kk.length); k0 = Math.min(k0, kk[0].seconds); k1 = Math.max(k1, kk[kk.length - 1].seconds); if (!(intrinsic && /Opacity/.test(mn) && j > 0) && keysMove(p, kk)) ck.push(q(nm)); } } catch (eKs) {} }
                if (intrinsic && !kf) continue;
                var v; try { v = kf ? p.getValueAtKey(p.getKeys()[0]) : p.getValue(); } catch (e) { continue; }
                var sw = null;
                if (kf && isTF(mn) && (j === 1 || j === 7)) { try { sw = loopSwing(c, p, seq, 40); } catch (eSw) {} }
                if (sw && j === 1) {
                    if (sw.am < 1e-3) continue;
                    var pv = []; for (var z = 0; z < sw.o.length && z < 8; z++) pv.push("[" + (sw.o[z][0] / sw.am).toFixed(3) + "," + (sw.o[z][1] / sw.am).toFixed(3) + "]");
                    ps.push('{"j":1,"n":"Position","v":' + sw.am.toFixed(2) + ',"kf":1,"am":' + sw.am.toFixed(2) + ',"pv":[' + pv.join(",") + "]}");
                    continue;
                }
                if (typeof v === "boolean") { if (!kf) ps.push('{"j":' + j + ',"n":' + q(nm) + ',"b":' + (v ? 1 : 0) + "}"); }
                else if (typeof v === "number" && isFinite(v)) {
                    if (kf) { var pk = null; try { pk = fxKeyPeak(p); } catch (eP) {} if (!pk || Math.abs(pk.peak - pk.base) < 1e-6) continue; ps.push('{"j":' + j + ',"n":' + q(nm) + ',"v":' + pk.peak + ',"kf":1' + (sw ? ',"am":' + sw.am.toFixed(3) : "") + "}"); }
                    else ps.push('{"j":' + j + ',"n":' + q(nm) + ',"v":' + v + "}");
                }
            }
            var sp = k1 > k0 ? Math.round((k1 - k0) / keySpd(clip) * 100) / 100 : 0;
            if (ps.length || ck.length || (sp && !intrinsic)) out.push('{"i":' + i + ',"n":' + q(compEn(c, cn)) + ',"p":[' + ps.join(",") + "]" + (ck.length ? ',"ck":[' + ck.join(",") + "]" : "") + (sp && !intrinsic ? ',"sp":' + sp + ',"kc":' + kc + ',"kn":['  + kn.join(",") + "]" : "") + "}");
        }
        return '{"id":' + q(clip.nodeId) + ',"t":' + (sel[0].t + 1) + ',"name":' + q(String(clip.name)) + ',"fx":[' + out.join(",") + "]}";
    }
    function fxSet(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length || sel[0].clip.nodeId !== o.id) return "ERR|nosel";
        var c = sel[0].clip.components[o.i]; if (!c) return "ERR|nofx";
        var p = c.properties[o.j]; if (!p) return "ERR|noprop";
        try {
            if (o.b !== undefined) { p.setValue(!!o.b, 1); return "OK"; }
            var v = Number(o.v);
            if (o.am) {   /* swing of a looping move: every key scales around the rest point */
                var sw = loopSwing(c, p, seq, 1e9); if (!sw || sw.am < 1e-4) return "ERR|flat";
                var g = Math.max(sw.two ? 0.5 : 0.05, v) / sw.am;   /* never flatten */
                for (var m = 0; m < sw.ks.length; m++) p.setValueAtKey(sw.ks[m], sw.two ? [sw.an[0] + sw.o[m][0] * g / sw.w, sw.an[1] + sw.o[m][1] * g / sw.h] : sw.o[m][0] * g, m === sw.ks.length - 1 ? 1 : 0);
                return "OK";
            }
            if (p.isTimeVarying()) {
                var pk = fxKeyPeak(p); if (!pk || Math.abs(pk.peak - pk.base) < 1e-6) return "ERR|flat";
                if (Math.abs(v - pk.base) < 1e-3) v = pk.base + (pk.peak > pk.base ? 0.01 : -0.01);   /* never flatten: the keys must stay editable */
                var f = (v - pk.base) / (pk.peak - pk.base);
                for (var k = 0; k < pk.ks.length; k++) p.setValueAtKey(pk.ks[k], pk.base + (pk.vals[k] - pk.base) * f, k === pk.ks.length - 1 ? 1 : 0);
                return "OK";
            }
            p.setValue(v, 1);
        } catch (e) { return "ERR|" + e; }
        return "OK";
    }
    /* jjang 2026-12-26 "좌in ... 그걸 느리게 할수있잖아": 길이 = time from this effect's first key to its last key.
       Every key of the component moves around the first key (values and interpolation kept). */
    function fxSpan(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length || sel[0].clip.nodeId !== o.id) return "ERR|nosel";
        var clip = sel[0].clip, c = clip.components[o.i]; if (!c) return "ERR|nofx";
        var props = [], t0 = Infinity, t1 = -Infinity, j, k;
        for (j = 0; j < c.properties.numItems; j++) {
            var p = c.properties[j], kf = false;
            try { kf = p.isTimeVarying(); } catch (e0) {}
            if (!kf) continue;
            var ks = null; try { ks = p.getKeys(); } catch (e1) {}
            if (!ks || ks.length < 2) continue;
            var rec = { p: p, t: [], v: [], it: [] };
            for (k = 0; k < ks.length; k++) {
                rec.t.push(ks[k].seconds);
                try { rec.v.push(p.getValueAtKey(ks[k])); } catch (e2) { rec.v.push(null); }
                var it = -1; try { if (p.getInterpolationTypeAtKey) it = p.getInterpolationTypeAtKey(ks[k]); } catch (e3) {}
                rec.it.push(it);
            }
            t0 = Math.min(t0, rec.t[0]); t1 = Math.max(t1, rec.t[rec.t.length - 1]);
            props.push(rec);
        }
        if (!props.length || !(t1 > t0)) return "ERR|nokeys";
        var info = seqInfo(seq), ksp = keySpd(clip), fr = ksp / info.fps, sec = Math.max(fr * 2, (Number(o.sec) || 0) * ksp);
        var lim = (Number(clip.end.seconds) - Number(clip.start.seconds) + Number(clip.inPoint.seconds)) * ksp - t0 - fr;
        if (lim > fr * 2 && sec > lim) sec = lim;
        var f = sec / (t1 - t0);
        for (j = 0; j < props.length; j++) {
            var r = props[j], last = -1;
            /* far keys first when stretching, near keys first when shrinking: a moved key never lands on one still to move */
            var order = []; for (k = 0; k < r.t.length; k++) order.push(k);
            if (f > 1) order.reverse();
            var nt = [];
            for (k = 0; k < r.t.length; k++) { var x = t0 + (r.t[k] - t0) * f; x = Math.round(x / fr) * fr; if (k > 0 && x <= nt[k - 1] + fr / 2) x = nt[k - 1] + fr; nt.push(x); }
            for (var m = 0; m < order.length; m++) {
                k = order[m];
                if (Math.abs(nt[k] - r.t[k]) < fr / 4) continue;
                var tn = new Time(); tn.seconds = nt[k];
                var to = new Time(); to.seconds = r.t[k];
                try { r.p.addKey(tn); } catch (e4) {}
                try { r.p.setValueAtKey(tn, r.v[k], 0); } catch (e5) {}
                if (r.it[k] >= 0) { try { r.p.setInterpolationTypeAtKey(tn, r.it[k], 0); } catch (e6) {} }
                try { r.p.removeKey(to); } catch (e7) {}
            }
        }
        try { var tl = new Time(); tl.seconds = t0; props[0].p.setValueAtKey(tl, props[0].v[0], 1); } catch (e8) {}
        return "OK|" + (Math.round(sec / ksp * 100) / 100);
    }
    /* speed of a looping move: write the pattern again with a longer / shorter period, up to the clip end
       (moving the old keys could not go slower than the clip, and went still early when faster).
       o: {id, i, per, pat: {pos: [[f,x,y]], rot: [[f,v]]}, pct, cur: percent now}; the swing now on the clip is kept */
    function fxLoop(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length || sel[0].clip.nodeId !== o.id) return "ERR|nosel";
        var clip = sel[0].clip, c = clip.components[o.i]; if (!c || !isTF(c.matchName)) return "ERR|nofx";
        var info = seqInfo(seq), ksp = keySpd(clip), tg = transformTargets(c), jobs = [], t0 = Infinity, nm, k, i;
        for (nm in o.pat) {
            var pt = o.pat[nm], pr = tg[nm]; if (!pt || !pt.length || !pr) continue;
            var on = false; try { on = pr.isTimeVarying(); } catch (e) {}
            var sw = on ? loopSwing(c, pr, seq, 1e9) : null; if (!sw) continue;
            var old = []; for (k = 0; k < sw.ks.length; k++) old.push(Number(sw.ks[k].ticks));
            old.sort(function (a, b) { return a - b; });
            t0 = Math.min(t0, old[0]); jobs.push({ pr: pr, pt: pt, sw: sw, old: old });
        }
        if (!jobs.length) return "ERR|nokeys";
        var fpsK = info.fps / 30, fr = info.tpf * ksp;
        var end = (Number(clip.inPoint.ticks) + Number(clip.end.ticks) - Number(clip.start.ticks)) * ksp;
        var N = Math.ceil((end - t0) / fr - 1e-6) - 1;   /* last frame of the clip, counted from the first key */
        /* [[frame, x, y]] at pct speed, up to the last frame; a cut-off stretch ends on its in-between value so the move never stops early */
        var gen = function (pt, pct) {
            var f = 100 / Math.max(5, Number(pct) || 100), pat = [], out = [];
            for (var a = 0; a < pt.length; a++) pat.push([pt[a][0] * f, pt[a][1], pt[a].length > 2 ? pt[a][2] : 0]);
            var arr = loopArr(pat, o.per * f, N / fpsK + o.per * f);
            for (a = 0; a < arr.length; a++) {
                var n = Math.round(arr[a][0] * fpsK), l = out.length ? out[out.length - 1] : null;
                if (n > N) { if (l && l[0] < N) { var u = (N - l[0]) / (n - l[0]); out.push([N, l[1] + (arr[a][1] - l[1]) * u, l[2] + (arr[a][2] - l[2]) * u]); } break; }
                if (l && l[0] === n) out[out.length - 1] = [n, arr[a][1], arr[a][2]]; else out.push([n, arr[a][1], arr[a][2]]);
            }
            return out;
        };
        var top = function (ks) { var m = 0; for (var a = 0; a < ks.length; a++) m = Math.max(m, Math.sqrt(ks[a][1] * ks[a][1] + ks[a][2] * ks[a][2])); return m; };
        for (i = 0; i < jobs.length; i++) {
            /* swing on the clip / swing the pattern would have at the present speed (a short clip may not reach the full swing) */
            var J = jobs[i], pa = top(gen(J.pt, o.cur)); if (!pa) continue;
            var g = J.sw.am / pa, ks2 = gen(J.pt, o.pct), nw = [];
            for (k = 0; k < ks2.length; k++) nw.push([t0 + ks2[k][0] * fr, J.sw.two ? [J.sw.an[0] + ks2[k][1] * g / J.sw.w, J.sw.an[1] + ks2[k][2] * g / J.sw.h] : ks2[k][1] * g]);
            if (nw.length < 2) continue;
            /* write first, then drop the old keys that have no new one at the same frame */
            setKeys(J.pr, nw);
            var a = 0;
            for (k = 0; k < J.old.length; k++) {
                while (a < nw.length - 1 && nw[a][0] < J.old[k] - fr / 4) a++;
                if (Math.abs(nw[a][0] - J.old[k]) > fr / 4) { try { J.pr.removeKey(mkTime(J.old[k])); } catch (e7) {} }
            }
            try { J.pr.setValueAtKey(mkTime(nw[0][0]), nw[0][1], 1); } catch (e8) {}
        }
        return "OK";
    }
    function selCount() {
        var seq = app.project.activeSequence;
        if (!seq) return "OK|0";
        var n = 0;
        try { var g = seq.getSelection(); n = g ? g.length : 0; } catch (e) { n = selectedClips(seq).length; }
        return "OK|" + n;
    }
    /* selection changes are pushed to the panel (no polling). Premiere calls the bound handler,
       the handler sends a CSXS event "com.0202.sel" carrying the number of selected clips. */
    function watchSel() {
        try { if (!$.global.__T0202_pp) $.global.__T0202_pp = new ExternalObject("lib:PlugPlugExternalObject"); } catch (e) { return "ERR|plugplug"; }
        if (typeof app.bind !== "function") return "ERR|nobind";
        $.global.__T0202_selFire = function () {
            try { var ev = new CSXSEvent(); ev.type = "com.0202.sel"; ev.data = String(selCount()).split("|")[1]; ev.dispatch(); } catch (e) {}
        };
        if (!$.global.__T0202_selBound) {
            try {
                app.bind("onActiveSequenceSelectionChanged", function () { $.global.__T0202_selFire(); });
                app.bind("onActiveSequenceChanged", function () { $.global.__T0202_selFire(); });
            } catch (e2) { return "ERR|bind"; }
            $.global.__T0202_selBound = true;
        }
        return "OK";
    }
    function tfKeyed(t) {
        var ks = [t.anchor, t.pos, t.scale, t.sw, t.rot, t.op];
        for (var i = 0; i < ks.length; i++) { try { if (ks[i] && ks[i].isTimeVarying()) return true; } catch (e) {} }
        return false;
    }
    function samePt(a, b) { try { return Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4; } catch (e) { return false; } }
    /* a "centre" Transform = un-keyed Transform whose anchor equals its position (left by the centre picker) */
    function findCentreTF(clip) {
        var comps = clip.components;
        for (var i = 0; i < comps.numItems; i++) {
            var c = comps[i];
            if (!isTF(c.matchName)) continue;
            var t = transformTargets(c);
            if (tfKeyed(t)) continue;
            var av = null, pv = null;
            try { av = t.anchor.getValue(); pv = t.pos.getValue(); } catch (e) {}
            var sc = 100, ro = 0, op = 100;
            try { sc = Number(t.scale.getValue()); ro = Number(t.rot.getValue()); op = Number(t.op.getValue()); } catch (e2) {}
            /* only a pure centre (no scale / rotation / fade of its own), so e.g. a punch-cut Transform is never reused */
            if (av && pv && samePt(av, pv) && Math.abs(sc - 100) < 0.01 && Math.abs(ro) < 0.01 && Math.abs(op - 100) < 0.01) return c;
        }
        return null;
    }
    /* centre picker: zooms already on the clip move to the point; a clip without a zoom gets a centre Transform
       that the next zoom / quick zoom reuses (its keys are written into it) */
    /* anchor of the first Transform (other than `skip`) that was moved off the clip centre by the picker */
    function pickedCentre(clip, skip) {
        var comps = clip.components;
        for (var i = 0; i < comps.numItems; i++) {
            var c = comps[i];
            if (!isTF(c.matchName)) continue;
            if (skip && c.properties.numItems && skip.properties.numItems && c === skip) continue;
            try {
                var av = transformTargets(c).anchor.getValue();
                if (Math.abs(Number(av[0]) - 0.5) > 1e-4 || Math.abs(Number(av[1]) - 0.5) > 1e-4) return [Number(av[0]), Number(av[1])];
            } catch (e) {}
        }
        return null;
    }
    /* frame size of the clip's own media (a nested sequence's frame, or the footage's video size) */
    function clipSrcSize(clip, info) {
        var pi = null;
        try { pi = clip.projectItem; } catch (e0) {}
        if (pi) {
            try {
                var seqs = app.project.sequences;
                for (var i = 0; i < seqs.numSequences; i++) {
                    var sq = seqs[i];
                    if (sq.projectItem && sq.projectItem.nodeId === pi.nodeId) return [Number(sq.frameSizeHorizontal), Number(sq.frameSizeVertical)];
                }
            } catch (e1) {}
            try {
                var md = String(pi.getProjectMetadata());
                var m = md.match(/VideoInfo>\s*(\d+)\s*x\s*(\d+)/);
                if (m) return [Number(m[1]), Number(m[2])];
            } catch (e2) {}
        }
        return [info.w, info.h]; /* graphics etc: same as the sequence */
    }
    /* the picker works on the SEQUENCE frame; Transform (an effect) works on the clip's SOURCE frame before Motion.
       invert Motion (position / scale / anchor) so the picked spot on screen is where the clip really pivots.
       returns a normalized point in source space, snapped to a whole source pixel. */
    function seqToSource(clip, info, pt) {
        var src = clipSrcSize(clip, info), sw = src[0], sh = src[1];
        var mp = [0.5, 0.5], ma = [0.5, 0.5], sx = 1, sy = 1;
        try {
            var comps = clip.components;
            for (var i = 0; i < comps.numItems; i++) {
                if (comps[i].matchName !== "AE.ADBE Motion") continue;
                var pr = comps[i].properties;
                var pv = pr[0].getValue(), sc = Number(pr[1].getValue()) / 100, scw = Number(pr[2].getValue()) / 100, uni = !!pr[3].getValue(), av = pr[5].getValue();
                mp = [Number(pv[0]), Number(pv[1])]; ma = [Number(av[0]), Number(av[1])];
                sy = sc || 1; sx = uni ? sy : (scw || 1);
                break;
            }
        } catch (e) {}
        var seqX = pt[0] * info.w, seqY = pt[1] * info.h;
        var srcX = ma[0] * sw + (seqX - mp[0] * info.w) / sx;
        var srcY = ma[1] * sh + (seqY - mp[1] * info.h) / sy;
        srcX = Math.round(srcX); srcY = Math.round(srcY);
        return [srcX / sw, srcY / sh];
    }
    /* original basis: the picked point is used as-is in the clip's own frame, snapped to a whole pixel */
    function snapSrc(clip, info, pt) {
        var src = clipSrcSize(clip, info), sw = src[0], sh = src[1];
        return [Math.round(pt[0] * sw) / sw, Math.round(pt[1] * sh) / sh];
    }
    /* off-centre pivot: Transform rounds its move to whole pixels each frame, which reads as shaking.
       Transform's own shutter (180) averages those steps out (measured: 0.6px jumps -> under 0.02px).
       Only switched on when the clip has no blur set, so a user's blur setting is kept. */
    function bicubic(t) {
        try { if (t.sampling) t.sampling.setValue(1, 1); } catch (e) {}
        try {
            var uc = t.useComp ? t.useComp.getValue() : false, sh = t.shutter ? Number(t.shutter.getValue()) : 0;
            if (uc || !sh) { t.useComp.setValue(false, 1); t.shutter.setValue(180, 1); }
        } catch (e2) {}
    }
    function shiftPos(pr, dx, dy) {
        var keyed = false;
        try { keyed = pr.isTimeVarying(); } catch (e) {}
        if (!keyed) { var v = pr.getValue(); pr.setValue([Number(v[0]) + dx, Number(v[1]) + dy], 1); return; }
        var ks = pr.getKeys() || [];
        for (var i = 0; i < ks.length; i++) {
            var kv = pr.getValueAtKey(ks[i]);
            pr.setValueAtKey(ks[i], [Number(kv[0]) + dx, Number(kv[1]) + dy], 1);
        }
    }
    /* centre picker: every Transform on the selected clips pivots around the point (anchor -> point, position shifted
       by the same amount so motion paths are kept). A clip with no Transform gets a centre Transform that the next
       preset writes into. */
    function setZoomAt(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var info = seqInfo(seq), qs = null;
        try { app.enableQE(); qs = qe.project.getActiveSequence(); } catch (eq) {}
        var moved = 0, made = 0;
        for (var k = 0; k < sel.length; k++) {
            var clip = seq.videoTracks[sel[k].t].clips[sel[k].c], comps = clip.components, hit = 0;
            var pt = snapSrc(clip, info, [o.x, o.y]);
            for (var i = 0; i < comps.numItems; i++) {
                var c = comps[i];
                if (!isTF(c.matchName)) continue;
                var t = transformTargets(c);
                try {
                    var a0 = t.anchor.getValue(), dx = pt[0] - Number(a0[0]), dy = pt[1] - Number(a0[1]);
                    t.anchor.setValue(pt, 1);
                    shiftPos(t.pos, dx, dy);
                    bicubic(t);
                    hit++;
                } catch (e3) {}
            }
            if (hit) { moved += hit; continue; }
            var cen = null;
            if (qs) { try { cen = addFxVerified(seq, sel[k], info, qs, "Transform"); } catch (e4) { cen = null; } }
            if (cen && isTF(cen.matchName)) {
                var tt = transformTargets(cen);
                try { tt.anchor.setValue(pt, 1); tt.pos.setValue(pt, 1); bicubic(tt); made++; } catch (e5) {}
            }
        }
        return "OK|" + moved + "|" + made;
    }

    /* the same preset on the same clips arriving again right after (seen on some Windows setups:
       one click, three Transforms) is answered with the previous result instead of running again */
    function applyPreset(p) {
        var seq0 = app.project.activeSequence;
        if (!seq0) return "ERR|noseq";
        var sel0 = selectedClips(seq0), key = "";
        try { key = p.toSource(); } catch (eK) { key = String(p.type) + p.scale + p.pos; }
        for (var s0 = 0; s0 < sel0.length; s0++) key += "|" + sel0[s0].t + ":" + sel0[s0].clip.start.ticks;
        var g = $.global, now = new Date().getTime();
        if (g.__T0202_lastKey === key && now - (g.__T0202_lastAt || 0) < 2000 && g.__T0202_lastRes) return g.__T0202_lastRes;
        var res = applyPresetRun(p);
        if (String(res).indexOf("OK") === 0) { g.__T0202_lastKey = key; g.__T0202_lastAt = new Date().getTime(); g.__T0202_lastRes = res; }
        return res;
    }
    /* clips whose effect keys Premiere can't time right: reversed (keys would run backwards, curves too). Time Remapping can't be told apart by script: getSpeed() = 1, no component */
    function needsNest(clip) {
        try { if (clip.isSpeedReversed && clip.isSpeedReversed()) return true; } catch (e0) {}
        var sp = 1; try { sp = Number(clip.getSpeed()); } catch (e1) {}
        if (sp < 0) return true;
        return false;
    }
    /* replace the clip by a nest of exactly its own range, same track, same place. Audio tracks are locked meanwhile, so linked sound stays. */
    function nestInPlace(seq, info, ref) {
        var clip = ref.clip, st = Number(clip.start.ticks), en = Number(clip.end.ticks), nm = String(clip.name), i, c;
        var vt = [], at = [], lk = [], inS = null, outS = null, sub = null, nv = seq.videoTracks.numTracks, na = seq.audioTracks.numTracks;
        try { inS = seq.getInPoint(); outS = seq.getOutPoint(); } catch (e0) {}
        for (i = 0; i < nv; i++) { try { vt.push(seq.videoTracks[i].isTargeted()); } catch (e1) { vt.push(false); } }
        for (i = 0; i < na; i++) { try { at.push(seq.audioTracks[i].isTargeted()); } catch (e2) { at.push(false); } try { lk.push(!!seq.audioTracks[i].isLocked()); } catch (e3) { lk.push(null); } }
        try {
            for (i = 0; i < nv; i++) seq.videoTracks[i].setTargeted(i === ref.t, true);
            for (i = 0; i < na; i++) seq.audioTracks[i].setTargeted(false, true);
            seq.setInPoint(st / TPS); seq.setOutPoint(en / TPS);
            sub = seq.createSubsequence(false);
        } catch (e4) { sub = null; }
        try {
            for (i = 0; i < nv; i++) seq.videoTracks[i].setTargeted(vt[i], true);
            for (i = 0; i < na; i++) seq.audioTracks[i].setTargeted(at[i], true);
            if (inS !== null) seq.setInPoint(Number(inS)); if (outS !== null) seq.setOutPoint(Number(outS));
        } catch (e5) {}
        try { app.project.openSequence(seq.sequenceID); } catch (e6) {}
        if (!sub || !sub.projectItem) return null;
        try { sub.name = nm + " Nest"; } catch (e7) {}
        try { sub.projectItem.moveBin(srcBin()); } catch (e8) {}
        /* never overwrite unless every audio track is really locked */
        var safeAudio = true;
        for (i = 0; i < na; i++) { try { seq.audioTracks[i].setLocked(1); if (!seq.audioTracks[i].isLocked()) safeAudio = false; } catch (e9) { safeAudio = false; } }
        var hit = null, tr = seq.videoTracks[ref.t];
        if (safeAudio) {
            var tm = new Time(); tm.ticks = String(st);
            try { tr.overwriteClip(sub.projectItem, tm); } catch (e10) {}
            for (c = 0; c < tr.clips.numItems; c++) if (Math.abs(Number(tr.clips[c].start.ticks) - st) < info.tpf / 2) hit = tr.clips[c];
        }
        for (i = 0; i < na; i++) if (lk[i] === false) { try { seq.audioTracks[i].setLocked(0); } catch (e11) {} }
        /* with every audio track locked Premiere puts the nest's (unneeded) sound on a new track: take it off again */
        try {
            app.enableQE();
            var qx = qe.project.getActiveSequence();
            for (i = seq.audioTracks.numTracks - 1; i >= na; i--) {
                var xt = seq.audioTracks[i];
                for (c = xt.clips.numItems - 1; c >= 0; c--) xt.clips[c].remove(false, false);
                if (!xt.clips.numItems) qx.removeAudioTrack(i);
            }
        } catch (e13) {}
        try { if (!hit || !hit.projectItem || hit.projectItem.nodeId !== sub.projectItem.nodeId) return null; } catch (e12) { return null; }
        return hit;
    }
    function applyPresetRun(p) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq);
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var qs = null;
        try { app.enableQE(); qs = qe.project.getActiveSequence(); } catch (e) {}
        if (!qs) return "ERR|notf|noqe";
        var needTF = !!(p.type === "rate" || p.scale || p.pos || p.rot || p.op || p.sw || p.sh || p.sScale);
        /* speed-changed clips: Transform keyframes land in the wrong place -> ask the user to nest first */
        var nested = 0;
        if (v3()) {
            var todo = [], keepN = [], nq;
            for (nq = 0; nq < sel.length; nq++) { if (needsNest(sel[nq].clip)) todo.push(nq); keepN.push([sel[nq].t, Number(sel[nq].clip.start.ticks)]); }
            for (nq = 0; nq < todo.length; nq++) {
                if (!nestInPlace(seq, info, sel[todo[nq]])) return "ERR|nest";
                nested++;
            }
            if (nested) {
                seq = app.project.activeSequence;
                for (nq = 0; nq < keepN.length; nq++) {
                    var ntr = seq.videoTracks[keepN[nq][0]];
                    for (var nc = 0; nc < ntr.clips.numItems; nc++) if (Math.abs(Number(ntr.clips[nc].start.ticks) - keepN[nq][1]) < info.tpf / 2) ntr.clips[nc].setSelected(true, true);
                }
                sel = selectedClips(seq);
                try { qs = qe.project.getActiveSequence(); } catch (eNq) {}
            }
        }
        if (needTF && !v3()) {
            for (var sq = 0; sq < sel.length; sq++) {
                var sc = sel[sq].clip, sv = 1, rv = false;
                try { sv = Number(sc.getSpeed()); } catch (eSq) { sv = 1; }
                try { rv = !!(sc.isSpeedReversed && sc.isSpeedReversed()); } catch (eRv) { rv = false; }
                if (rv || (sv && Math.abs(Math.abs(sv) - 1) > 1e-6)) return "ERR|speed|" + Math.round(Math.abs(sv) * 100) + "%";
            }
        }
        var ph = Number(seq.getPlayerPosition().ticks);
        var fpsK = info.fps / 30;
        var pxK = Math.min(info.w, info.h) / 1080;
        var done = 0, failed = 0, info2 = "", missing = {}, fitted = 0;
        lastReport = "";

        for (var s = 0; s < sel.length; s++) {
            var ref = sel[s];
            var clip = ref.clip;
            var cs = Number(clip.start.ticks), ce = Number(clip.end.ticks), cin = Number(clip.inPoint.ticks);
            var startT = (p.anchor === "playhead" && ph >= cs && ph < ce) ? ph : cs;
            startT = cs + Math.round((startT - cs) / info.tpf) * info.tpf;
            var endT = ce - info.tpf;
            if (endT <= startT) endT = startT + info.tpf;
            /* effect keyframes live in media time: on a speed-changed clip one sequence frame covers `spd` media frames */
            var spd = 1;
            try { spd = Math.abs(Number(clip.getSpeed())) || 1; } catch (eSp) { spd = 1; }
            var kin = cin * keySpd(clip), src = function (seqT) { return kin + (seqT - cs) * spd; };

            /* extra effects first (QE puts new ones on top, so Transform added last ends up on top) */
            var fxl = p.fx || [], matteFix = false;
            for (var x = 0; x < fxl.length; x++) {
                var fc = null;
                try { fc = addFxVerified(seq, ref, info, qs, fxl[x].fx); } catch (ex) { fc = null; }
                if (!fc) { missing[fxl[x].fx] = 1; continue; }
                fxl[x]._comp = fc;
            }

            var tg = null, cx = 0.5, cy = 0.5;
            if (needTF) {
                var comp = null;
                /* zoom / quick zoom: write into the centre Transform left by the picker, keeping its centre */
                /* a centre Transform left by the picker is reused by ANY Transform preset, keeping its centre */
                var cenUsed = null;
                if (p.centre) { try { cenUsed = findCentreTF(seq.videoTracks[ref.t].clips[ref.c]); } catch (eC) { cenUsed = null; } }
                comp = cenUsed;
                if (!comp) { try { comp = addFxVerified(seq, ref, info, qs, "Transform"); } catch (e3) { comp = null; } }
                if (!comp || !isTF(comp.matchName)) { failed++; continue; }
                tg = transformTargets(comp);
                cx = 0.5; cy = 0.5;
                if (cenUsed) { try { var av0 = tg.anchor.getValue(); cx = Number(av0[0]); cy = Number(av0[1]); } catch (eAv) {} }
                else {
                    /* new Transform on a clip whose other Transforms were re-centred: pivot around the same point */
                    var cc = p.centre ? pickedCentre(seq.videoTracks[ref.t].clips[ref.c], comp) : null;
                    if (cc) { cx = cc[0]; cy = cc[1]; try { tg.anchor.setValue([cx, cy], 1); tg.pos.setValue([cx, cy], 1); } catch (eCc) {} }
                }
                if (Math.abs(cx - 0.5) > 1e-4 || Math.abs(cy - 0.5) > 1e-4) bicubic(tg);
            }

            if (p.type === "rate") {
                var sec = (endT - startT) / TPS;
                var big = Math.round(Math.min(100 + p.rate * sec, p.max || 200) * 100) / 100;
                var v0 = p.dir > 0 ? 100 : big, v1 = p.dir > 0 ? big : 100;
                try { tg.uni.setValue(true, 1); } catch (e6) {}
                setKeys(tg.scale, [[src(startT), v0], [src(endT), v1]]);
                info2 = v0 + "-" + v1;
                report(ref, seq.videoTracks[ref.t].clips[ref.c], tg);
                done++;
                continue;
            }

            /* time mapping */
            var A = { scale: p.scale, pos: p.pos, rot: p.rot, op: p.op, sw: p.sw, sh: p.sh };
            var fxKeys = [];
            for (x = 0; x < fxl.length; x++) {
                var ks = fxl[x].keys || [];
                for (var y = 0; y < ks.length; y++) {
                    var arrK = ks[y][1];
                    /* text-band fill: map Crop Top 100..0 onto this clip's text rows (bottom..top, in %) */
                    /* graphic box (crop wipes): 0..100 now means "graphic fully shown .. fully hidden" instead of the whole frame */
                    var bx = (p.bands && p.bands[s] && fxl[x].fx === "Crop") ? p.bands[s] : null, side = ks[y][0];
                    /* the box was measured on screen (after Motion); Crop works before Motion, so undo the clip's Motion offset */
                    if (bx) {
                        try {
                            var mpb = motionPos(seq.videoTracks[ref.t].clips[ref.c]), ox = (mpb[0] - 0.5) * 100, oy = (mpb[1] - 0.5) * 100;
                            bx = [bx[0] - oy, bx[1] - oy].concat(bx.length >= 4 ? [bx[2] - ox, bx[3] - ox] : []);
                        } catch (eMo) {}
                    }
                    if (bx && (side === "Top" || side === "Bottom" || ((side === "Left" || side === "Right") && bx.length >= 4))) {
                        var lo, span, mk = [];
                        if (side === "Top") { lo = bx[0]; span = bx[1] - bx[0]; }
                        else if (side === "Bottom") { lo = 100 - bx[1]; span = bx[1] - bx[0]; }
                        else if (side === "Left") { lo = bx[2]; span = bx[3] - bx[2]; }
                        else { lo = 100 - bx[3]; span = bx[3] - bx[2]; }
                        /* motion blur on = feathered edge: widen the box by the feather so no ghost is left at start/end;
                           a Wave Warp after the crop bends the edge up/down by its height, widen by that too */
                        var fth = 0, sv0 = fxl[x].set || [];
                        for (var f0 = 0; f0 < sv0.length; f0++) if (sv0[f0][0] === "Edge Feather") fth = Number(sv0[f0][1]) || 0;
                        for (var w0 = 0; w0 < fxl.length; w0++) {
                            if (fxl[w0].fx !== "Wave Warp") continue;
                            var ws = fxl[w0].set || [];
                            for (var w1 = 0; w1 < ws.length; w1++) if (ws[w1][0] === "Wave Height") fth += (Number(ws[w1][1]) || 0) * 1.5 / 1.2;
                        }
                        if (fth > 0) {
                            var padP = fth * 1.2 / ((side === "Top" || side === "Bottom") ? info.h : info.w) * 100;
                            lo -= padP; span += padP * 2;
                        }
                        for (var z = 0; z < arrK.length; z++) mk.push([arrK[z][0], Math.max(0, Math.min(100, Math.round((lo + (arrK[z][1] / 100) * span) * 100) / 100))]);
                        arrK = mk;
                    }
                    fxKeys.push({ x: x, name: ks[y][0], arr: arrK });
                }
            }
            var toSeq, nm;
            if (p.type === "span") {
                var spanF = (endT - startT) / info.tpf;
                toSeq = function (f) { return startT + Math.round(f * spanF) * info.tpf; };
            } else {
                if (p.type === "loop" && p.period > 0) {
                    var F = ((endT - startT) / info.tpf) / fpsK;
                    for (nm in A) A[nm] = loopArr(A[nm], p.period, F);
                    for (y = 0; y < fxKeys.length; y++) fxKeys[y].arr = loopArr(fxKeys[y].arr, p.period, F);
                }
                var lastF = 0;
                for (nm in A) if (A[nm] && A[nm].length) lastF = Math.max(lastF, A[nm][A[nm].length - 1][0]);
                for (y = 0; y < fxKeys.length; y++) if (fxKeys[y].arr.length) lastF = Math.max(lastF, fxKeys[y].arr[fxKeys[y].arr.length - 1][0]);
                var base = startT, fit = 1;
                if (p.type === "out") {
                    base = ce - info.tpf - Math.round(lastF * fpsK) * info.tpf;
                    if (base < cs) base = cs;
                }
                /* clip (or the part after the start point) is shorter than the move: squeeze it to fit */
                var availF = (endT - base) / info.tpf, needF = lastF * fpsK;
                if (p.type !== "loop" && !p.noFit && needF > availF && needF > 0 && availF > 0) { fit = availF / needF; fitted++; }
                toSeq = function (f) { return base + Math.round(f * fpsK * fit) * info.tpf; };
            }
            /* repeating keys (e.g. a twinkle) from lfrom to the clip end; never part of the fit/squeeze above */
            if (p.type !== "span") {
                var Fend = ((endT - startT) / info.tpf) / (fpsK * (fit || 1));
                for (x = 0; x < fxl.length; x++) {
                    var lk = fxl[x].lkeys || [], lp = Number(fxl[x].lper) || 0, l0 = Number(fxl[x].lfrom) || 0;
                    if (!lk.length || lp <= 0) continue;
                    for (y = 0; y < lk.length; y++) {
                        var cyc = loopArr(lk[y][1], lp, Fend - l0), gen = [];
                        for (var g2 = 0; g2 < cyc.length; g2++) gen.push([cyc[g2][0] + l0, cyc[g2][1]]);
                        var hitK = -1;
                        for (var q2 = 0; q2 < fxKeys.length; q2++) if (fxKeys[q2].x === x && fxKeys[q2].name === lk[y][0]) hitK = q2;
                        if (hitK < 0) fxKeys.push({ x: x, name: lk[y][0], arr: gen });
                        else {
                            var pre = [];
                            for (var q3 = 0; q3 < fxKeys[hitK].arr.length; q3++) if (fxKeys[hitK].arr[q3][0] < l0) pre.push(fxKeys[hitK].arr[q3]);
                            fxKeys[hitK].arr = pre.concat(gen);
                        }
                    }
                }
            }
            var conv = function (arr, fn) {
                var out = [], seen = {};
                if (!arr) return out;
                for (var i = 0; i < arr.length; i++) {
                    var tk = src(toSeq(arr[i][0]));
                    if (tk > src(ce) - 1) continue;
                    var v = fn(arr[i]);
                    if (seen[tk] !== undefined) { out[seen[tk]][1] = v; continue; }
                    seen[tk] = out.length;
                    out.push([tk, v]);
                }
                return out;
            };
            var num = function (k) { return k[1]; };
            var posFn = function (k) {
                /* offsets are relative to the clip centre - or to the picked centre (anchor = position = that point) */
                if (p.posToY) return [cx + (k[1] * pxK) / info.w, cy + k[2] * (p.posToY / info.h - 0.5)];
                return [cx + (k[1] * pxK) / info.w, cy + (k[2] * pxK) / info.h];
            };

            if (tg) {
                var nonUni = !!(A.sw || A.sh);
                try { tg.uni.setValue(!nonUni, 1); } catch (e6b) {}
                if (p.sScale && !A.scale && !nonUni) tg.scale.setValue(p.sScale, 1);
                if (nonUni) {
                    setKeys(tg.scale, conv(A.sh || A.scale, num));
                    setKeys(tg.sw, conv(A.sw || A.scale, num));
                } else {
                    setKeys(tg.scale, conv(A.scale, num));
                }
                if (p.shutter) {
                    try { tg.useComp.setValue(false, 1); } catch (e7) {}
                    try { tg.shutter.setValue(p.shutter, 1); } catch (e8) {}
                }
                setKeys(tg.pos, conv(A.pos, posFn));
                setKeys(tg.rot, conv(A.rot, num));
                setKeys(tg.op, conv(A.op, num));
            }

            for (x = 0; x < fxl.length; x++) {
                var c2 = fxl[x]._comp;
                if (!c2) continue;
                var st = fxl[x].set || [];
                for (y = 0; y < st.length; y++) {
                    var pr = prmByName(c2, st[y][0], fxl[x].fx);
                    var sv = st[y][1];
                    /* Track Matte "Matte" popup stores the track's internal id (not its position): in a fresh sequence V3 = 3,
                       but after tracks were added/deleted V3 can be id 10. Use the real id of the track right below. */
                    if (sv === "$BELOW") { matteFix = true; sv = ref.t; try { var tb = seq.videoTracks[ref.t - 1]; if (tb && tb.id !== undefined && tb.id !== null && String(tb.id) !== "") sv = Number(tb.id); } catch (eTB) {} }
                    if (pr) { try { pr.setValue(sv, 1); } catch (e9) {} } else missing[fxl[x].fx + ":" + st[y][0]] = 1;
                }
            }
            /* Premiere moves a track matte by the matted clip's own Motion position (on top of where the matte layer
               already is), so a text that was moved with Motion gets its fill shifted twice. Cancel it on the hidden matte
               copy below with a Transform that moves it back by the same amount. */
            if (matteFix) {
                matteFix = false;
                try { fixMatteShift(seq, ref, info, qs); } catch (eMF) {}
            }
            for (y = 0; y < fxKeys.length; y++) {
                var c3 = fxl[fxKeys[y].x]._comp;
                if (!c3) continue;
                var pr2 = prmByName(c3, fxKeys[y].name, fxl[fxKeys[y].x].fx);
                if (pr2) setKeys(pr2, conv(fxKeys[y].arr, num)); else missing[fxl[fxKeys[y].x].fx + ":" + fxKeys[y].name] = 1;
            }
            /* colour params: [name, [r,g,b]] */
            for (x = 0; x < fxl.length; x++) {
                var c5 = fxl[x]._comp, cl5 = fxl[x].color || [];
                if (!c5) continue;
                for (y = 0; y < cl5.length; y++) {
                    var pr5 = prmByName(c5, cl5[y][0], fxl[x].fx);
                    if (!pr5) { missing[fxl[x].fx + ":" + cl5[y][0]] = 1; continue; }
                    try { pr5.setColorValue(255, cl5[y][1][0], cl5[y][1][1], cl5[y][1][2], 1); } catch (e10) { missing[fxl[x].fx + ":" + cl5[y][0] + "(color)"] = 1; }
                }
            }
            /* rate keys: value grows linearly per second from start point to clip end */
            for (x = 0; x < fxl.length; x++) {
                var c4 = fxl[x]._comp, rt = fxl[x].rate || [];
                if (!c4) continue;
                for (y = 0; y < rt.length; y++) {
                    var pr3 = prmByName(c4, rt[y][0], fxl[x].fx);
                    if (!pr3) { missing[fxl[x].fx + ":" + rt[y][0]] = 1; continue; }
                    setKeys(pr3, [[src(startT), 0], [src(endT), Math.round(rt[y][1] * (endT - startT) / TPS * 100) / 100]]);
                }
            }
            /* step keys: value grows rate/sec but jumps n times per second (hold keys) - choppy hand-drawn look without Posterize Time */
            for (x = 0; x < fxl.length; x++) {
                var c6 = fxl[x]._comp, sp = fxl[x].step || [];
                if (!c6) continue;
                for (y = 0; y < sp.length; y++) {
                    var pr6 = prmByName(c6, sp[y][0], fxl[x].fx);
                    if (!pr6) { missing[fxl[x].fx + ":" + sp[y][0]] = 1; continue; }
                    stepKeys(pr6, startT, endT, sp[y][1], sp[y][2], src);
                }
            }
            for (x = 0; x < fxl.length; x++) fxl[x]._comp = null;
            report(ref, seq.videoTracks[ref.t].clips[ref.c], tg);
            done++;
        }
        var miss = [];
        for (var mk in missing) miss.push(mk);
        if (!done && failed) return "ERR|notf|" + lastErr;
        return "OK|" + done + "|" + failed + "|" + info2 + "|" + miss.join(",") + "|" + fitted + "|" + nested;
    }

    /* ---------- favourite effects ---------- */
    function listEffects() {
        try { app.enableQE(); } catch (e) {}
        var v = [], a = [];
        try { v = splitList(qe.project.getVideoEffectList()); } catch (e1) {}
        try { a = splitList(qe.project.getAudioEffectList()); } catch (e2) {}
        var vt = [], at = [];
        try { vt = splitList(qe.project.getVideoTransitionList()); } catch (e3) {}
        try { at = splitList(qe.project.getAudioTransitionList()); } catch (e4) {}
        return "OK|" + v.join("\t") + "|" + a.join("\t") + "|" + vt.join("\t") + "|" + at.join("\t");
    }
    /* transition at the cut nearest the playhead inside each selected clip (start or end), 1 second, centered */
    function addTransition(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq);
        try { app.enableQE(); } catch (e) {}
        var qs = qe.project.getActiveSequence();
        var au = o.k === "at";
        var sel = au ? selectedAudio(seq) : selectedClips(seq);
        if (!sel.length) return au ? "ERR|noasel" : "ERR|nosel";
        var tr = null;
        try { tr = au ? qe.project.getAudioTransitionByName(o.n) : qe.project.getVideoTransitionByName(o.n); } catch (e1) {}
        if (!tr) return "ERR|nofx";
        var ph = Number(seq.getPlayerPosition().ticks);
        var fps = Math.round(info.fps);
        var dur = "00:00:01:00", off = "00:00:00:00";
        var n = 0, errs = [];
        for (var s = 0; s < sel.length; s++) {
            var clip = sel[s].clip, cs = Number(clip.start.ticks), ce = Number(clip.end.ticks);
            var atStart = Math.abs(ph - cs) <= Math.abs(ph - ce);
            var qi = null;
            try { qi = qeItemFor(au ? qs.getAudioTrackAt(sel[s].t) : qs.getVideoTrackAt(sel[s].t), sel[s].c, clip, info.tpf); } catch (e2) {}
            if (!qi) { errs.push("qe"); continue; }
            var ok = false;
            try { qi.addTransition(tr, atStart, dur, off, 0.5, false, true); ok = true; } catch (e3) { errs.push(String(e3)); }
            if (!ok) { try { qi.addTransition(tr, atStart); ok = true; } catch (e4) { errs.push(String(e4)); } }
            if (ok) n++;
        }
        if (!n && errs.length) lastErr = "transition: " + errs.join(" ; ");
        return "OK|" + n;
    }

    /* o: {n: name, a: 1 for audio} */
    function addEffect(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq);
        try { app.enableQE(); } catch (e) {}
        var qs = qe.project.getActiveSequence();
        var sel = o.a ? selectedAudio(seq) : selectedClips(seq);
        if (!sel.length) return o.a ? "ERR|noasel" : "ERR|nosel";
        var fx = o.a ? getAudioFx(o.n) : getVideoFx(o.n);
        if (!fx) return "ERR|nofx";
        var n = 0;
        for (var s = 0; s < sel.length; s++) {
            try {
                if (o.a) {
                    var qi = qeItemFor(qs.getAudioTrackAt(sel[s].t), sel[s].c, sel[s].clip, info.tpf);
                    if (qi) {
                        qi.addAudioEffect(fx); n++;
                        /* saved / preset values: the new effect is the last component with this name */
                        if (o.vals) {
                            try {
                                var cl = seq.audioTracks[sel[s].t].clips[sel[s].c], cs = cl.components, hit = null;
                                for (var ci = cs.numItems - 1; ci >= 0; ci--) if (cs[ci].displayName === o.n || fxEn(cs[ci].displayName) === o.n) { hit = cs[ci]; break; }
                                if (hit) applyVals(hit, o.vals, Number(cl.inPoint.ticks));
                            } catch (eAv) {}
                        }
                    }
                } else {
                    var cmp = addVideoFxTo(seq, sel[s], info, qs, fx);
                    if (cmp) { n++; if (o.vals) applyVals(cmp, o.vals, Number(sel[s].clip.inPoint.ticks), keySpd(sel[s].clip)); }
                }
            } catch (e2) {}
        }
        return "OK|" + n;
    }

    /* saved effect values: [[index, displayName, value], ...] - matched by name first, then position */
    /* v[3] (optional): keyframes [[ticks after the clip's in point, value, interpolation], ...] from a Premiere preset */
    function applyVals(comp, vals, cin, ksp) {
        for (var i = 0; i < vals.length; i++) {
            var v = vals[i], pr = null, k;
            try { for (k = 0; k < comp.properties.numItems; k++) if (comp.properties[k].displayName === v[1]) { pr = comp.properties[k]; break; } } catch (e) {}
            if (!pr) { try { pr = comp.properties[v[0]]; } catch (e2) {} }
            if (!pr) continue;
            if (v[3] && v[3].length && cin !== undefined) {
                try {
                    pr.setTimeVarying(true);
                    for (var j = 0; j < v[3].length; j++) {
                        var kf = v[3][j], t = mkTime((cin + Math.round(kf[0])) * (ksp || 1));
                        pr.addKey(t);
                        pr.setValueAtKey(t, kf[1], j === v[3].length - 1 ? 1 : 0);
                        var it = kf[2] === 4 || kf[2] === 5 || kf[2] === 6 ? kf[2] : 0;
                        try { pr.setInterpolationTypeAtKey(t, it, j === v[3].length - 1 ? 1 : 0); } catch (eI) {}
                    }
                } catch (eK) {}
                continue;
            }
            try { pr.setValue(v[2], 1); } catch (e3) {}
        }
    }
    /* read the current values of effect `o.n` on the first selected clip (the last instance of it) */
    function captureFx(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var cs = sel[0].clip.components, want = String(o.n).toLowerCase(), comp = null, i;
        var base = want.replace(/\s*\(legacy\)$/, "");
        for (i = 0; i < cs.numItems; i++) {
            var dn = String(cs[i].displayName).toLowerCase();
            if (dn === want || dn === base || dn.replace(/\s*\(legacy\)$/, "") === base) comp = cs[i];
        }
        if (!comp) return "ERR|nocomp";
        var out = [];
        for (i = 0; i < comp.properties.numItems; i++) {
            var pr = comp.properties[i], v;
            try { v = pr.getValue(); } catch (e) { continue; }
            var t = typeof v;
            if (t === "number" || t === "boolean") out.push([i, pr.displayName, v]);
            else if (v && v.length !== undefined && v.length <= 4) {
                var ok = true, arr = [];
                for (var k = 0; k < v.length; k++) { if (typeof v[k] !== "number") ok = false; arr.push(v[k]); }
                if (ok) out.push([i, pr.displayName, arr]);
            }
        }
        return "OK|" + encodeURIComponent(out.toSource());
    }

    /* every added video effect on the first selected clip, with its current values (for "save with values" favourites) */
    function readVals(comp) {
        var out = [];
        for (var i = 0; i < comp.properties.numItems; i++) {
            var pr = comp.properties[i], v;
            try { v = pr.getValue(); } catch (e) { continue; }
            var t = typeof v;
            if (t === "number" || t === "boolean") out.push([i, pr.displayName, v]);
            else if (v && v.length !== undefined && v.length <= 4) {
                var ok = true, arr = [];
                for (var k = 0; k < v.length; k++) { if (typeof v[k] !== "number") ok = false; arr.push(v[k]); }
                if (ok) out.push([i, pr.displayName, arr]);
            }
        }
        return out;
    }
    function listClipFx() {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var cs = sel[0].clip.components, out = [];
        for (var i = 0; i < cs.numItems; i++) {
            var c = cs[i], mn = "";
            try { mn = String(c.matchName); } catch (e) {}
            if (/ADBE (Motion|Opacity)$|Time Remapping|ADBE Text$|Graphic Parameters/i.test(mn)) continue;
            if (i < 2 && /^(Motion|Opacity|\uBAA8\uC158|\uBD88\uD22C\uBA85\uB3C4)$/.test(String(c.displayName))) continue;
            out.push({ n: String(c.displayName), vals: readVals(c) });
        }
        return "OK|" + encodeURIComponent(out.toSource());
    }

    /* ---------- custom curve baking ---------- */
    function bez(x1, y1, x2, y2, x) {
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        var lo = 0, hi = 1, t = x;
        for (var i = 0; i < 40; i++) {
            t = (lo + hi) / 2;
            var cx = 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
            if (cx < x) lo = t; else hi = t;
        }
        return 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
    }

    function classify(match, pi) {
        if (match === "AE.ADBE Motion") return pi === 0 ? "pos" : (pi === 1 || pi === 2) ? "scale" : pi === 4 ? "rot" : "other";
        if (match === "AE.ADBE Opacity") return pi === 0 ? "op" : "skip";
        if (isTF(match)) return pi === 1 ? "pos" : (pi === 3 || pi === 4) ? "scale" : pi === 7 ? "rot" : pi === 8 ? "op" : "other";
        return "other";
    }

    function lerp(a, b, e) {
        if (typeof a === "number" && typeof b === "number") return a + (b - a) * e;
        if (a && b && a.length !== undefined && a.length === b.length) {
            var r = [];
            for (var i = 0; i < a.length; i++) {
                if (typeof a[i] !== "number") return null;
                r.push(a[i] + (b[i] - a[i]) * e);
            }
            return r;
        }
        return null;
    }

    function same(a, b) {
        if (typeof a === "number") return a === b;
        if (a && b && a.length !== undefined) {
            for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
            return true;
        }
        return true;
    }

    function readKeys(prm) {
        var ks = prm.getKeys(), out = [];
        if (!ks) return out;
        for (var i = 0; i < ks.length; i++) {
            var tk = Number(ks[i].ticks);
            out.push([tk, prm.getValueAtKey(ks[i])]);
        }
        out.sort(function (x, y) { return x[0] - y[0]; });
        return out;
    }

    function restoreParam(prm, sn) {
        var keep = {};
        for (var i = 0; i < sn.orig.length; i++) keep[sn.orig[i][0]] = true;
        var cur = readKeys(prm);
        for (var j = 0; j < cur.length; j++) {
            if (!keep[cur[j][0]]) prm.removeKey(mkTime(cur[j][0]));
        }
        for (var k = 0; k < sn.orig.length; k++) {
            prm.setValueAtKey(mkTime(sn.orig[k][0]), sn.orig[k][1], k === sn.orig.length - 1 ? 1 : 0);
        }
    }

    /* o: {x1,y1,x2,y2, props:{pos,scale,rot,op,other}, scope:'all'|'playhead', step} */
    function applyCurve(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq);
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var ph = Number(seq.getPlayerPosition().ticks);
        var step = Math.max(1, o.step || 1) * info.tpf;
        var clipsDone = 0, segs = 0;

        for (var s = 0; s < sel.length; s++) {
            var clip = sel[s].clip;
            var cs = Number(clip.start.ticks), cin = Number(clip.inPoint.ticks);
            var ksp = keySpd(clip), phSrc = (cin + (ph - cs)) * ksp;
            var touched = false;
            var comps = clip.components;
            for (var ci = 0; ci < comps.numItems; ci++) {
                if (o.comp !== undefined && ci !== o.comp) continue;   /* per-effect curve (panel 2026-12-26) */
                var comp = comps[ci];
                var props = comp.properties;
                for (var pi = 0; pi < props.numItems; pi++) {
                    var cat = classify(comp.matchName, pi);
                    if (cat === "skip" || (!o.props[cat] && o.comp === undefined)) continue;
                    var prm = props[pi];
                    var tv = false;
                    try { tv = prm.isTimeVarying(); } catch (e) {}
                    if (!tv) continue;
                    var key = clip.nodeId + "|" + ci + "|" + pi;
                    var cur = readKeys(prm);
                    if (cur.length < 2) continue;
                    var sn = snaps[key];
                    if (sn && cur.length === sn.baked) {
                        restoreParam(prm, sn);
                        cur = readKeys(prm);
                    } else {
                        sn = { orig: cur };
                        snaps[key] = sn;
                    }
                    var anchors = sn.orig;
                    for (var k = 0; k < anchors.length - 1; k++) {
                        var k0 = anchors[k][0], k1 = anchors[k + 1][0];
                        var v0 = anchors[k][1], v1 = anchors[k + 1][1];
                        if (o.scope === "playhead" && !(phSrc >= k0 && phSrc <= k1)) continue;
                        if (typeof v0 === "boolean" || same(v0, v1)) continue;
                        if (lerp(v0, v1, 0.5) === null) continue;
                        var len = k1 - k0;
                        for (var tk = k0 + step * ksp; tk < k1 - info.tpf * ksp / 2; tk += step * ksp) {
                            var t = mkTime(tk);
                            prm.addKey(t);
                            prm.setValueAtKey(t, lerp(v0, v1, bez(o.x1, o.y1, o.x2, o.y2, (tk - k0) / len)), 0);
                        }
                        segs++;
                        touched = true;
                    }
                    sn.baked = prm.getKeys() ? prm.getKeys().length : 0;
                    try { prm.setValueAtKey(mkTime(anchors[anchors.length - 1][0]), anchors[anchors.length - 1][1], 1); } catch (e2) {}
                }
            }
            if (touched) clipsDone++;
        }
        return "OK|" + clipsDone + "|" + segs;
    }

    function restoreCurve() {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var n = 0;
        for (var s = 0; s < sel.length; s++) {
            var clip = sel[s].clip;
            var comps = clip.components;
            for (var ci = 0; ci < comps.numItems; ci++) {
                var props = comps[ci].properties;
                for (var pi = 0; pi < props.numItems; pi++) {
                    var key = clip.nodeId + "|" + ci + "|" + pi;
                    if (!snaps[key]) continue;
                    try { restoreParam(props[pi], snaps[key]); n++; } catch (e) {}
                    delete snaps[key];
                }
            }
        }
        return "OK|" + n;
    }

    /* diagnostic dump for remote troubleshooting */
    function diag() {
        var o = [];
        try { o.push("Premiere " + app.version + " build " + app.build); } catch (e) {}
        try { o.push("locale " + $.locale + " / os " + $.os); } catch (e1) {}
        o.push("lastErr " + lastErr);
        o.push("last " + lastReport);
        try {
            app.enableQE();
            var list = splitList(qe.project.getVideoEffectList()), hit = [];
            for (var i = 0; i < list.length; i++) if (/trans|geometr|\uBCC0\uD615|\uBCC0\uD658/i.test(list[i])) hit.push(list[i]);
            o.push("fx(" + list.length + "): " + hit.join(" / "));
            var t1 = null; try { t1 = qe.project.getVideoEffectByName("Transform"); } catch (e2) {}
            o.push("byName(Transform) " + (t1 ? "ok" : "null"));
            try { o.push("tmp " + Folder.temp.fsName + " -> " + tmpDir().fsName); } catch (eT) {}
        } catch (e3) { o.push("qe err " + e3); }
        try {
            var seq = app.project.activeSequence;
            o.push("seq " + seq.name + " " + seq.frameSizeHorizontal + "x" + seq.frameSizeVertical);
            var sel = selectedClips(seq), qs = qe.project.getActiveSequence();
            for (var s = 0; s < sel.length && s < 3; s++) {
                var cl = sel[s].clip, cm = [];
                for (var k = 0; k < cl.components.numItems; k++) cm.push(cl.components[k].matchName);
                o.push("sel V" + (sel[s].t + 1) + "#" + sel[s].c + " " + cl.name + " start " + cl.start.ticks + " | " + cm.join(","));
                var qt = qs.getVideoTrackAt(sel[s].t), it = [];
                for (var q = 0; q < qt.numItems && q < 12; q++) { var x = qt.getItemAt(q); it.push(x.type + ":" + x.name + "@" + qeTicks(x)); }
                o.push("  qe " + it.join(" ; "));
                try { var td = textDump(cl); if (td) o.push("  text " + td); } catch (eTd) {}
            }
        } catch (e4) { o.push("seq err " + e4); }
        return o.join("\n");
    }


    /* typewriter (Korean jamo): the panel builds the steps, we only read / keyframe the Source Text param.
       Source Text holds a JSON string; the panel sends a template with @@0202T@@ (text) / "@@0202L@@" (length). */
    var SRC_TEXT_NAMES = /^(Source Text|\uC18C\uC2A4 \uD14D\uC2A4\uD2B8|\u30BD\u30FC\u30B9\u30C6\u30AD\u30B9\u30C8)$/i;
    function srcTextParam(clip) {
        /* only ever touch the Text component (AE.ADBE Text): name match first, then its first param (= Source Text) */
        var i, j, c, pr;
        for (i = 0; i < clip.components.numItems; i++) {
            c = clip.components[i];
            if (c.matchName !== "AE.ADBE Text") continue;
            for (j = 0; j < c.properties.numItems; j++) {
                pr = c.properties[j];
                if (SRC_TEXT_NAMES.test(String(pr.displayName))) { srcInfo = "Text#" + j + " [" + pr.displayName + "]"; return pr; }
            }
            if (c.properties.numItems) { srcInfo = "Text#0 [" + c.properties[0].displayName + "] (first)"; return c.properties[0]; }
        }
        return null;
    }
    var srcInfo = "", typerRaw = "";
    /* admin debugging: dump Source Text before/after into the dev folder when it exists on this machine */
    function typerDump(txt) {
        try {
            var d = new Folder("~/workspace/0202Transition/_tmp"); if (!d.exists) return;
            var f = new File(d.fsName + "/typer_dump.txt"); f.encoding = "UTF-8";
            if (f.open("w")) { f.write(txt); f.close(); }
        } catch (e) {}
    }
    /* what the Text component looks like on this Premiere (for the status line when reading fails) */
    function textDump(clip) {
        var o = [];
        for (var i = 0; i < clip.components.numItems; i++) {
            var c = clip.components[i];
            if (c.matchName !== "AE.ADBE Text") continue;
            for (var j = 0; j < c.properties.numItems && j < 4; j++) {
                var pr = c.properties[j], tv = "?";
                try { tv = (pr.isTimeVarying() ? "KEY " : ""); } catch (eT) { tv = ""; }
                try { var v = pr.getValue(); tv += typeof v + ":" + String(v).length + ":" + String(v).substr(0, 300); } catch (e) { tv = "ERR " + e.message; }
                o.push(c.matchName.replace("AE.ADBE ", "") + "#" + j + " [" + pr.displayName + "] " + tv);
            }
        }
        return o.join(" ; ");
    }
    function textGet() {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var out = [];
        for (var k = 0; k < sel.length; k++) {
            var prm = srcTextParam(sel[k].clip), v = "";
            if (prm) { try { v = String(prm.getValue()); } catch (e) { v = ""; } }
            if (v.indexOf("{") < 0) lastErr = "text: " + textDump(sel[k].clip);
            if (k === 0) typerRaw = v;
            out.push(encodeURIComponent(v));
        }
        return "OK|" + out.join(";");
    }
    function textType(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var info = seqInfo(seq), ph = Number(seq.getPlayerPosition().ticks), done = 0, fail = 0, squeezed = 0;
        for (var k = 0; k < sel.length; k++) {
            var it = o.clips[k]; if (!it || !it.steps || !it.steps.length) { fail++; continue; }
            var clip = sel[k].clip, prm = srcTextParam(clip);
            if (!prm) { fail++; continue; }
            var cs = Number(clip.start.ticks), ce = Number(clip.end.ticks), cin = Number(clip.inPoint.ticks), spd = 1;
            try { spd = Math.abs(Number(clip.getSpeed())) || 1; } catch (eS) {}
            var st = (o.anchor === "playhead" && ph >= cs && ph < ce) ? ph : cs;
            st = cs + Math.round((st - cs) / info.tpf) * info.tpf;
            var n = it.steps.length, fpk = o.fpk || 2;
            var room = Math.floor((ce - st) / info.tpf) - 1;
            if (n * fpk > room) { fpk = Math.max(1, Math.floor(room / n)); squeezed++; }
            var tpl = decodeURIComponent(it.tpl);
            try { prm.setTimeVarying(false); } catch (e0) {}
            try { prm.setTimeVarying(true); } catch (e1) {}
            var okAll = true;
            for (var i = 0; i < n; i++) {
                var f = Math.min(i * fpk, Math.max(0, room));
                var t = mkTime(cin * keySpd(clip) + (st + f * info.tpf - cs) * spd);
                var val = tpl.split("@@0202T@@").join(decodeURIComponent(it.steps[i][0])).split("\"@@0202L@@\"").join(String(it.steps[i][1]));
                try { prm.addKey(t); prm.setValueAtKey(t, val, i === n - 1 ? 1 : 0); } catch (eK) { okAll = false; lastErr = "textType key " + eK.message; break; }
            }
            var back = "", back0 = "";
            try { back = String(prm.getValueAtKey(mkTime(cin * keySpd(clip) + (st + Math.min((n - 1) * fpk, Math.max(0, room)) * info.tpf - cs) * spd))); } catch (eB) { back = "ERR " + eB.message; }
            try { back0 = String(prm.getValue()); } catch (eB0) { back0 = "ERR " + eB0.message; }
            typerDump("SRC " + srcInfo + "\n\n=== RAW (before)\n" + typerRaw + "\n\n=== SENT (last step)\n" + tpl.split("@@0202T@@").join(decodeURIComponent(it.steps[n - 1][0])).split("\"@@0202L@@\"").join(String(it.steps[n - 1][1])) +
                "\n\n=== READBACK at last key\n" + back + "\n\n=== getValue now\n" + back0 + "\n\nerr " + lastErr);
            lastReport = "typer " + srcInfo + " steps " + n + " fpk " + fpk + " len " + tpl.length;
            if (okAll) done++; else fail++;
        }
        return "OK|" + done + "|" + fail + "|" + squeezed;
    }


    /* typewriter v2: Source Text can't be written by script in Premiere 26, so we build the steps as an FCP XML
       sequence of real text clips (one per keystroke), import it, and drop that sequence in as one nested clip. */
    function xmlEsc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
    function typerXml(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq), sel = selectedClips(seq), ref = sel.length ? sel[0] : null;
        var ph = Number(seq.getPlayerPosition().ticks), st;
        if (ref) { var cs = Number(ref.clip.start.ticks), ce = Number(ref.clip.end.ticks); st = (o.anchor === "playhead" && ph >= cs && ph < ce) ? ph : cs; }
        else st = ph;
        st = Math.round(st / info.tpf) * info.tpf;
        var steps = [], i;
        for (i = 0; i < o.steps.length; i++) steps.push(decodeURIComponent(o.steps[i]));
        var n = steps.length, fpk = o.fpk || 2;
        var hold = ref ? Math.round((Number(ref.clip.end.ticks) - st) / info.tpf) - (n - 1) * fpk : Math.round(info.fps * 2);
        if (hold < fpk) hold = Math.max(fpk, Math.round(info.fps));
        var total = (n - 1) * fpk + hold;
        var tb = Math.round(info.fps), ntsc = Math.abs(info.fps - tb) > 0.01 ? "TRUE" : "FALSE";
        var rate = "<rate><timebase>" + tb + "</timebase><ntsc>" + ntsc + "</ntsc></rate>";
        /* XML font size renders ~1.93x in Premiere, so we send size/1.93 to get the size the user typed */
        var font = xmlEsc(decodeURIComponent(o.font || "")), size = Math.round((o.size || 100) * info.h / 1080), col = o.color || [255, 255, 255];
        var items = "", t = 0;
        for (i = 0; i < n; i++) {
            var d = i === n - 1 ? hold : fpk, tx = xmlEsc(steps[i]);
            items += '<generatoritem id="g' + i + '"><name>' + tx + '</name><duration>' + d + '</duration>' + rate + '<start>' + t + '</start><end>' + (t + d) + '</end><in>0</in><out>' + d + '</out><enabled>TRUE</enabled><anamorphic>FALSE</anamorphic><alphatype>black</alphatype>' +
                '<effect><name>Text</name><effectid>Text</effectid><effectcategory>Text</effectcategory><effecttype>generator</effecttype><mediatype>video</mediatype>' +
                '<parameter><parameterid>str</parameterid><name>Text</name><value>' + tx + '</value></parameter>' +
                (font ? '<parameter><parameterid>fontname</parameterid><name>Font</name><value>' + font + '</value></parameter>' : '') +
                '<parameter><parameterid>fontsize</parameterid><name>Size</name><valuemin>0</valuemin><valuemax>1000</valuemax><value>' + Math.round(size / 1.93) + '</value></parameter>' +
                '<parameter><parameterid>fontcolor</parameterid><name>Font Color</name><value><alpha>255</alpha><red>' + col[0] + '</red><green>' + col[1] + '</green><blue>' + col[2] + '</blue></value></parameter>' +
                '</effect></generatoritem>';
            t += d;
        }
        var name = decodeURIComponent(o.name || "typer");
        var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="4"><sequence id="s1"><name>' + xmlEsc(name) + '</name><duration>' + total + '</duration>' + rate +
            '<media><video><format><samplecharacteristics>' + rate + '<width>' + info.w + '</width><height>' + info.h + '</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format><track>' + items + '</track></video></media></sequence></xmeml>';
        /* free track: first video track above the selected clip (or from V1) with nothing in [st, st+total) */
        var en = st + total * info.tpf, tIdx = -1;
        for (var ti = ref ? ref.t + 1 : 0; ti < seq.videoTracks.numTracks && tIdx < 0; ti++) {
            var tr = seq.videoTracks[ti], free = true;
            for (var c = 0; c < tr.clips.numItems; c++) { var k = tr.clips[c]; if (Number(k.start.ticks) < en && Number(k.end.ticks) > st) { free = false; break; } }
            if (free) tIdx = ti;
        }
        if (tIdx < 0) return "ERR|notrack";
        var f = new File(tmpDir().fsName + SEP + "typer_" + new Date().getTime() + ".xml");
        f.encoding = "UTF-8"; if (!f.open("w")) return "ERR|write"; f.write(xml); f.close();
        var before = {}, s0;
        for (s0 = 0; s0 < app.project.sequences.numSequences; s0++) before[app.project.sequences[s0].sequenceID] = 1;
        app.project.importFiles([f.fsName], true, app.project.rootItem, false);
        try { f.remove(); } catch (eR) {}
        var nseq = null;
        for (s0 = 0; s0 < app.project.sequences.numSequences; s0++) { var q = app.project.sequences[s0]; if (!before[q.sequenceID]) nseq = q; }
        if (!nseq) return "ERR|import";
        /* text start point: left-aligned typing grows to the right, so start left of centre by about half the final width */
        /* Text Position = left end of the baseline. The panel measured the final text (width / font size) with the real font. */
        var wpx = (o.wr || 0.9 * steps[n - 1].length) * size;
        var px = Math.max(0.02, 0.5 - wpx / 2 / info.w), py = 0.5 + size * 0.36 / info.h;
        try {
            var ntr = nseq.videoTracks[0];
            for (var m = 0; m < ntr.clips.numItems; m++) {
                var cl = ntr.clips[m];
                for (var ci = 0; ci < cl.components.numItems; ci++) {
                    var cp = cl.components[ci];
                    if (cp.matchName !== "AE.ADBE Text") continue;
                    for (var pi = 0; pi < cp.properties.numItems; pi++) if (/^(Position|\uC704\uCE58|\u4F4D\u7F6E)$/.test(cp.properties[pi].displayName)) { cp.properties[pi].setValue([px, py], 1); break; }
                }
            }
        } catch (eP) {}
        /* tidy: move the step sequence into a "0202 typer" bin */
        try {
            var bin = binNamed(app.project.rootItem, "0202 \uD0C0\uC790", "0202 Typing");
            if (bin && nseq.projectItem) nseq.projectItem.moveBin(bin);
        } catch (eB) {}
        var tm = new Time(); tm.ticks = String(st);
        seq.videoTracks[tIdx].overwriteClip(nseq.projectItem, tm);
        try { app.project.openSequence(seq.sequenceID); } catch (eO) {}
        return "OK|" + n + "|" + (tIdx + 1) + "|" + total;
    }


    /* typewriter v3: clone the selected text clip's own style. We export the sequence as FCP XML (the panel reads the
       clip's Source Text blob from it), the panel writes a step sequence XML, and we import + nest it here. */
    function typerProbe() {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var sel = selectedClips(seq);
        if (!sel.length) return "OK|none";
        var cl = sel[0].clip, isText = false;
        for (var i = 0; i < cl.components.numItems; i++) if (cl.components[i].matchName === "AE.ADBE Text") isText = true;
        if (!isText) return "OK|none";
        var info = seqInfo(seq);
        var f = new File(tmpDir().fsName + SEP + "typer_src_" + new Date().getTime() + ".xml");
        if (!seq.exportAsFinalCutProXML(f.fsName, 1)) return "ERR|export";
        for (var w = 0; w < 40 && !f.exists; w++) $.sleep(100);
        return "OK|text|" + f.fsName + "|" + sel[0].t + "|" + cl.start.ticks + "|" + cl.end.ticks + "|" + info.tpf;
    }
    function typerImport(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq), path = decodeURIComponent(o.path);
        var st = Number(o.start), total = Number(o.frames), tRef = Number(o.track);
        var en = st + total * info.tpf, tIdx = -1;
        for (var ti = tRef + 1; ti < seq.videoTracks.numTracks && tIdx < 0; ti++) {
            var tr = seq.videoTracks[ti], free = true;
            for (var c = 0; c < tr.clips.numItems; c++) { var k = tr.clips[c]; if (Number(k.start.ticks) < en && Number(k.end.ticks) > st) { free = false; break; } }
            if (free) tIdx = ti;
        }
        if (tIdx < 0) return "ERR|notrack";
        var before = {}, s0;
        for (s0 = 0; s0 < app.project.sequences.numSequences; s0++) before[app.project.sequences[s0].sequenceID] = 1;
        app.project.importFiles([path], true, app.project.rootItem, false);
        try { new File(path).remove(); } catch (eR) {}
        var nseq = null;
        for (s0 = 0; s0 < app.project.sequences.numSequences; s0++) { var q = app.project.sequences[s0]; if (!before[q.sequenceID]) nseq = q; }
        if (!nseq) return "ERR|import";
        try {
            var bin = binNamed(app.project.rootItem, "0202 \uD0C0\uC790", "0202 Typing");
            if (bin && nseq.projectItem) nseq.projectItem.moveBin(bin);
        } catch (eB) {}
        var tm = new Time(); tm.ticks = String(st);
        seq.videoTracks[tIdx].overwriteClip(nseq.projectItem, tm);
        /* hide the original text underneath (switch it off, not deleted, so it can come back) */
        var off = 0;
        if (o.hideSrc) {
            var rt = seq.videoTracks[tRef];
            for (var r = 0; r < rt.clips.numItems; r++) { var rc = rt.clips[r]; if (Number(rc.start.ticks) === st || (Number(rc.start.ticks) <= st && Number(rc.end.ticks) > st)) { try { rc.disabled = true; off++; } catch (eD) {} break; } }
        }
        try { app.project.openSequence(seq.sequenceID); } catch (eO) {}
        return "OK|" + (tIdx + 1) + "|" + off;
    }
    function tmpPath(name) { return tmpDir().fsName + SEP + name; }

    /* ---------- source tab (2026-11-30, admin test): drop PNG sources (underline, highlighter, speech box, colour matte,
       letterbox, vignette) and adjustment layers on a free track. The panel draws the PNG; files live in a folder that
       is NOT cleaned up (the project points at them). ---------- */
    function srcDir() {
        var base = Folder.myDocuments ? Folder.myDocuments.fsName : safeBase();
        if (SEP === "\\" && /[^\x00-\x7F]|~/.test(base)) base = safeBase();
        var d1 = new Folder(base + SEP + "0202Transition"); if (!d1.exists) d1.create();
        var d2 = new Folder(d1.fsName + SEP + "sources"); if (!d2.exists) d2.create();
        var sq = app.project.activeSequence, out = d2.fsName, proj = "";
        /* 2.1.113 (jjang): sources live next to the saved project in "0202Transition_src", so they work offline and Collect Files finds them */
        try {
            var pp = String(app.project.path || "");
            if (/\.prproj$/i.test(pp)) {
                var pf = new File(pp).parent;
                if (pf && pf.exists && !(SEP === "\\" && /[^\x00-\x7F]|~/.test(pf.fsName))) {
                    var d3 = new Folder(pf.fsName + SEP + "0202Transition_src"); if (!d3.exists) d3.create();
                    if (d3.exists) { out = d3.fsName; proj = "P"; }
                }
            }
        } catch (eP) {}
        return "OK|" + out + "|" + SEP + "|" + (sq ? sq.frameSizeHorizontal : 1920) + "|" + (sq ? sq.frameSizeVertical : 1080) + "|" + (sq ? selectedClips(sq).length : 0) + "|" + proj + "|" + d2.fsName;
    }
    function srcBin() {
        var name = "0202 \uC18C\uC2A4", root = app.project.rootItem;   /* "0202 \uC18C\uC2A4" */
        var bad = "0202 \u00CF\u00DC\u00E5\u00CF\u00E4\u00A7";   /* same name read in the wrong encoding (before 2.1.10) */
        for (var b = 0; b < root.children.numItems; b++) {
            var it = root.children[b];
            if (it.type !== 2) continue;
            if (it.name === name) return it;
            if (it.name === bad) { try { it.name = name; } catch (eRn) {} return it; }
        }
        return binNamed(root, name, "0202 Sources");
    }
    function trackFree(tr, st, en) {
        /* 3.0.4: a locked track takes no clip (overwriteClip silently does nothing) -> never pick it */
        try { if (tr.isLocked()) return false; } catch (eLk) {}
        for (var c = 0; c < tr.clips.numItems; c++) { var k = tr.clips[c]; if (Number(k.start.ticks) < en && Number(k.end.ticks) > st) return false; }
        return true;
    }
    /* range + reference track: selected clip(s) span, else playhead + default length */
    function srcRange(seq, info, o) {
        var sel = selectedClips(seq), st, en, ref = -1;
        if (o.whole) {
            /* guides: the whole sequence */
            var se = Number(seq.end); if (!(se > 0)) { try { se = Number(seq.end.ticks); } catch (eW) {} }
            return { st: 0, en: Math.max(se, info.tpf * Math.round(info.fps * 3)), ref: -1, sel: sel };
        }
        if (!sel.length && (o.where === "aboveTop" || o.aboveT)) return srcRange(seq, info, { whole: 1 });
        if (sel.length && !o.playhead) {
            st = Infinity; en = 0;
            for (var i = 0; i < sel.length; i++) { st = Math.min(st, Number(sel[i].clip.start.ticks)); en = Math.max(en, Number(sel[i].clip.end.ticks)); ref = Math.max(ref, sel[i].t); }
        } else {
            st = Number(seq.getPlayerPosition().ticks);
            /* 2.1.127 (jjang "소스에도 … 클립 적용위치 … 프리셋과 동기화"): 클립 시작 = start of the selected clip, else of the top clip under the playhead */
            if (o.cs) {
                var cs = -1;
                if (sel.length) { cs = Infinity; for (var c0 = 0; c0 < sel.length; c0++) cs = Math.min(cs, Number(sel[c0].clip.start.ticks)); }
                else for (var t0 = seq.videoTracks.numTracks - 1; t0 >= 0 && cs < 0; t0--) {
                    var cl0 = seq.videoTracks[t0].clips;
                    for (var c1 = 0; c1 < cl0.numItems; c1++) { var k0 = cl0[c1]; if (Number(k0.start.ticks) <= st && Number(k0.end.ticks) > st && !/\(0202\)$/.test(k0.name)) { cs = Number(k0.start.ticks); break; } }
                }
                if (cs >= 0 && cs < Infinity) st = cs;
            }
            st = Math.round(st / info.tpf) * info.tpf;
            en = st + Math.round((Number(o.sec) || 3) * info.fps) * info.tpf;
        }
        return { st: st, en: en, ref: ref, sel: sel };
    }
    function pickTrack(seq, rg, where) {
        var n = seq.videoTracks.numTracks, i;
        if (where === "top") {
            if (trackFree(seq.videoTracks[n - 1], rg.st, rg.en) && n > 1) return { t: n - 1, below: false };
            try { app.enableQE(); qe.project.getActiveSequence().addTracks(1, n, 0); } catch (eT) {}
            if (seq.videoTracks.numTracks > n) return { t: seq.videoTracks.numTracks - 1, below: false, added: true };
            return null;
        }
        if (where === "lowFree") {
            for (i = 1; i < n; i++) if (trackFree(seq.videoTracks[i], rg.st, rg.en)) return { t: i, below: false };
            return pickTrack(seq, rg, "top");
        }
        if (where === "aboveTop") {
            /* right above the selection if that track is free there, otherwise on top (a new track when the top one is taken) */
            var up = rg.ref >= 0 ? rg.ref + 1 : 1;
            if (up < n && trackFree(seq.videoTracks[up], rg.st, rg.en)) return { t: up, below: false };
            return pickTrack(seq, rg, "top");
        }
        var wantBelow = where === "below" || where === "belowOnly";
        if (wantBelow && rg.ref > 0) for (i = rg.ref - 1; i >= 1; i--) if (trackFree(seq.videoTracks[i], rg.st, rg.en)) return { t: i, below: true };
        if (where === "belowOnly" && rg.ref >= 0) {
            /* no free track under the text: insert an empty video track right under it (the text moves up one) */
            var ck = rg.sel.length ? rg.sel[rg.sel.length - 1].clip : null, cst = ck ? String(ck.start.ticks) : "", cnm = ck ? ck.name : "";
            try { app.enableQE(); qe.project.getActiveSequence().addTracks(1, rg.ref, 0); } catch (eQ) {}
            if (seq.videoTracks.numTracks > n) {
                for (var t2 = 1; t2 < seq.videoTracks.numTracks; t2++) {
                    var tr2 = seq.videoTracks[t2];
                    for (var c2 = 0; c2 < tr2.clips.numItems; c2++) {
                        var k2 = tr2.clips[c2];
                        if (String(k2.start.ticks) === cst && k2.name === cnm && trackFree(seq.videoTracks[t2 - 1], rg.st, rg.en)) { rg.ref = t2; return { t: t2 - 1, below: true, added: true }; }
                    }
                }
            }
            return null;
        }
        for (i = (rg.ref >= 0 ? rg.ref + 1 : 1); i < n; i++) if (trackFree(seq.videoTracks[i], rg.st, rg.en)) return { t: i, below: false };
        /* no free track: add one on top (QE), then use it */
        try { app.enableQE(); qe.project.getActiveSequence().addTracks(1, n, 0); } catch (eA) {}
        if (seq.videoTracks.numTracks > n && trackFree(seq.videoTracks[n], rg.st, rg.en)) return { t: n, below: false, added: true };
        return null;
    }
    function placeItem(seq, info, item, rg, tk) {
        var tm = new Time(); tm.ticks = String(rg.st);
        seq.videoTracks[tk.t].overwriteClip(item, tm);
        var tr = seq.videoTracks[tk.t], clip = null;
        for (var c = 0; c < tr.clips.numItems; c++) if (Math.abs(Number(tr.clips[c].start.ticks) - rg.st) < info.tpf / 2) clip = tr.clips[c];
        if (!clip) return null;
        if (Math.abs(Number(clip.end.ticks) - rg.en) > info.tpf / 2) { try { var te = new Time(); te.ticks = String(rg.en); clip.end = te; } catch (eE) {} }
        /* select only the new clip, so the panel can animate it with the normal preset engine */
        for (var s = 0; s < rg.sel.length; s++) { try { rg.sel[s].clip.setSelected(false, true); } catch (eS) {} }
        try { clip.setSelected(true, true); } catch (eS2) {}
        return clip;
    }
    function srcPlace(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq), path = decodeURIComponent(o.path), f = new File(path);
        if (!f.exists) return "ERR|file";
        var rg = srcRange(seq, info, o);
        if (o.needSel && rg.ref < 0) return "ERR|nosel";
        if (o.whole) { for (var s0 = 0; s0 < rg.sel.length; s0++) { try { rg.sel[s0].clip.setSelected(false, true); } catch (eD) {} } rg.sel = []; }
        var tk = pickTrack(seq, rg, o.where);
        if (!tk) return o.where === "belowOnly" ? "ERR|nobelow" : "ERR|notrack";
        var bin = srcBin();
        app.project.importFiles([f.fsName], true, bin, false);
        var item = null;
        for (var b = bin.children.numItems - 1; b >= 0 && !item; b--) { try { if (new File(bin.children[b].getMediaPath()).fsName === f.fsName) item = bin.children[b]; } catch (eM) {} }
        if (!item) return "ERR|import";
        var clip = placeItem(seq, info, item, rg, tk);
        if (!clip) return "ERR|place";
        /* highlighter that had to go ABOVE the text: Multiply, like a real marker (text stays readable) */
        if (!tk.below && o.multiplyAbove) {
            try {
                for (var ci = 0; ci < clip.components.numItems; ci++) {
                    var cp = clip.components[ci];
                    if (cp.matchName !== "AE.ADBE Opacity") continue;
                    for (var pi = 0; pi < cp.properties.numItems; pi++) if (pi === 1 || /blend|\uD63C\uD569/i.test(cp.properties[pi].displayName)) { cp.properties[pi].setValue(Number(o.blendVal) || 3, 1); break; }
                }
            } catch (eB) {}
        }
        return "OK|" + (tk.t + 1) + "|" + (tk.below ? 1 : 0) + "|" + (tk.added ? 1 : 0);
    }
    /* adjustment layer: reuse one from the project (Premiere's scripting can't create one) */
    function findAdj(item) {
        for (var i = 0; i < item.children.numItems; i++) {
            var it = item.children[i];
            if (it.type === 2) { var r = findAdj(it); if (r) return r; continue; }
            var adj = false;
            try { if (typeof it.isAdjustmentLayer === "function") adj = it.isAdjustmentLayer(); } catch (e1) {}
            if (!adj && /^(adjustment layer|\uC870\uC815 \uB808\uC774\uC5B4)/i.test(it.name)) adj = true;
            if (adj) return it;
        }
        return null;
    }
    function srcAdjust(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq), item = findAdj(app.project.rootItem);
        if (!item) return "ERR|noadj";
        var rg = srcRange(seq, info, o);
        var tk = pickTrack(seq, rg, "above");
        if (!tk) return "ERR|notrack";
        var clip = placeItem(seq, info, item, rg, tk);
        if (!clip) return "ERR|place";
        return "OK|" + (tk.t + 1) + "|0|" + (tk.added ? 1 : 0);
    }

    /* leg stretch (2026-11-30, admin test) — duplicate method (the user's doc):
       copy the selected clip onto the track right above (same source range, same Motion/Opacity/effects incl. keys),
       then on the COPY only: Crop the top down to the waist + Transform stretches below the waist (non-uniform scale,
       pivot on the waist, in the clip's source space). The original is never touched; delete the copy to undo. */
    function copyProp(src, dst) {
        if (!src || !dst) return;
        var tv = false;
        try { tv = src.isTimeVarying(); } catch (e0) {}
        if (tv) {
            try {
                var keys = src.getKeys();
                dst.setTimeVarying(true);
                for (var k = 0; k < keys.length; k++) {
                    var v = src.getValueAtKey(keys[k]);
                    dst.addKey(keys[k]); dst.setValueAtKey(keys[k], v, k === keys.length - 1 ? 1 : 0);
                    try { dst.setInterpolationTypeAtKey(keys[k], src.getInterpolationTypeAtKey ? src.getInterpolationTypeAtKey(keys[k]) : 0, 0); } catch (eI) {}
                }
                return;
            } catch (eK) {}
        }
        try { dst.setValue(src.getValue(), 1); } catch (e1) {}
    }
    function copyComp(src, dst) {
        var n = Math.min(src.properties.numItems, dst.properties.numItems);
        for (var j = 0; j < n; j++) copyProp(src.properties[j], dst.properties[j]);
    }
    function findByNode(seq, nodeId) {
        for (var t = 0; t < seq.videoTracks.numTracks; t++) {
            var tr = seq.videoTracks[t];
            for (var c = 0; c < tr.clips.numItems; c++) if (tr.clips[c].nodeId === nodeId) return { t: t, c: c, clip: tr.clips[c] };
        }
        return null;
    }
    var INTRINSIC = { "AE.ADBE Motion": 1, "AE.ADBE Opacity": 1, "AE.ADBE Time Remapping": 1, "AE.ADBE Text": 1 };
    /* nest-first copy (multicam / clips with effects): make a sub-sequence of exactly this clip's range on its own
       track (createSubsequence keeps the multicam angle, effects and keyframes as they are), and drop that nest on
       the free track above. Sequence in/out and track targeting are put back afterwards. */
    function nestCopy(seq, info, clip, t0, dt, st, en) {
        var vt = [], at = [], i, inS = null, outS = null;
        try { inS = seq.getInPoint(); outS = seq.getOutPoint(); } catch (e0) {}
        for (i = 0; i < seq.videoTracks.numTracks; i++) { try { vt.push(seq.videoTracks[i].isTargeted()); } catch (e1) { vt.push(false); } }
        for (i = 0; i < seq.audioTracks.numTracks; i++) { try { at.push(seq.audioTracks[i].isTargeted()); } catch (e2) { at.push(false); } }
        var sub = null;
        try {
            for (i = 0; i < seq.videoTracks.numTracks; i++) seq.videoTracks[i].setTargeted(i === t0, true);
            for (i = 0; i < seq.audioTracks.numTracks; i++) seq.audioTracks[i].setTargeted(false, true);
            seq.setInPoint(st / 254016000000); seq.setOutPoint(en / 254016000000);
            sub = seq.createSubsequence(false);
        } catch (eS) { sub = null; }
        try {
            for (i = 0; i < vt.length && i < seq.videoTracks.numTracks; i++) seq.videoTracks[i].setTargeted(vt[i], true);
            for (i = 0; i < at.length && i < seq.audioTracks.numTracks; i++) seq.audioTracks[i].setTargeted(at[i], true);
            if (inS !== null) seq.setInPoint(Number(inS)); if (outS !== null) seq.setOutPoint(Number(outS));
        } catch (eR) {}
        try { app.project.openSequence(seq.sequenceID); } catch (eO) {}
        if (!sub || !sub.projectItem) return null;
        try { sub.name = String(clip.name) + (isEn() ? " legs" : " \uB2E4\uB9AC"); } catch (eN) {}       /* "<clip> \uB2E4\uB9AC" */
        try { sub.projectItem.moveBin(srcBin()); } catch (eB) {}
        var tm = new Time(); tm.ticks = String(st);
        seq.videoTracks[dt].overwriteClip(sub.projectItem, tm);
        var tr = seq.videoTracks[dt];
        for (var c = 0; c < tr.clips.numItems; c++) if (Math.abs(Number(tr.clips[c].start.ticks) - st) < info.tpf / 2) return { c: c, clip: tr.clips[c] };
        return null;
    }
    function hasEffects(clip) {
        try { for (var i = 0; i < clip.components.numItems; i++) if (!INTRINSIC[clip.components[i].matchName]) return true; } catch (e) {}
        return false;
    }
    function legOne(seq, info, qs, ref, waist, amt, notes) {
        var clip = ref.clip, nid = clip.nodeId, pi = clip.projectItem;
        if (!pi) return "nopi";
        var sp = 1; try { sp = Number(clip.getSpeed()); } catch (eSp) {}
        if (sp && Math.abs(Math.abs(sp) - 1) > 1e-6) return "speed";
        var st = Number(clip.start.ticks), en = Number(clip.end.ticks);
        /* 1) the track right above must be free here; if not, insert one there */
        var t0 = ref.t, n = seq.videoTracks.numTracks, dt = -1;
        if (t0 + 1 < n && trackFree(seq.videoTracks[t0 + 1], st, en)) dt = t0 + 1;
        else {
            try { qs.addTracks(1, t0 + 1, 0); } catch (eQ) {}
            var o2 = findByNode(seq, nid); if (o2) { ref = o2; clip = o2.clip; t0 = o2.t; }
            if (seq.videoTracks.numTracks > n && t0 + 1 < seq.videoTracks.numTracks && trackFree(seq.videoTracks[t0 + 1], st, en)) { dt = t0 + 1; notes.added = 1; }
        }
        if (dt < 0) return "notrack";
        /* 2) drop the same source range there; remove the audio that comes along */
        var audBefore = {}, at, ac;
        for (at = 0; at < seq.audioTracks.numTracks; at++) for (ac = 0; ac < seq.audioTracks[at].clips.numItems; ac++) audBefore[seq.audioTracks[at].clips[ac].nodeId] = 1;
        /* multicam: isMulticamClip() says false for a multicam clip in the timeline (seen 11-30), but its source is a
           sequence -> any sequence source (multicam or nest) goes the nest-first way so the angle/content stays exact */
        var mc = false; try { mc = !!(pi.isMulticamClip && pi.isMulticamClip()); } catch (eMc) {}
        try { if (!mc && pi.isSequence && pi.isSequence()) mc = true; } catch (eSq) {}
        if (mc || hasEffects(clip)) {
            /* nest first, then stretch the nest (frame space = screen space, so the waist is used as-is) */
            var nc = nestCopy(seq, info, clip, t0, dt, st, en);
            for (at = 0; at < seq.audioTracks.numTracks; at++) {
                var atr0 = seq.audioTracks[at];
                for (ac = atr0.clips.numItems - 1; ac >= 0; ac--) { var a0 = atr0.clips[ac]; if (!audBefore[a0.nodeId]) { try { a0.remove(0, 0); } catch (eA0) {} } }
            }
            if (!nc) return "nest";
            var nref = { t: dt, c: nc.c, clip: nc.clip }, wy0 = waist;
            var crop0 = addVideoFxTo(seq, nref, info, qs, getVideoFx("Crop"));
            if (crop0) { try { prmByName(crop0, "Top", "Crop").setValue(wy0 * 100, 1); } catch (eC0) {} } else notes.nocrop = 1;
            nref.clip = seq.videoTracks[dt].clips[nc.c];
            var tf0 = addVideoFxTo(seq, nref, info, qs, getVideoFx("Transform"));
            if (!tf0 || !isTF(tf0.matchName)) return "notf";
            var t2 = transformTargets(tf0);
            try { t2.uni.setValue(false, 1); } catch (eU0) {}
            try { t2.anchor.setValue([0.5, wy0], 1); t2.pos.setValue([0.5, wy0], 1); } catch (eP0) {}
            try { t2.scale.setValue(amt * 100, 1); t2.sw.setValue(100, 1); } catch (eS0) {}
            bicubic(t2);
            notes.track = dt + 1; notes.nested = (notes.nested || 0) + 1;
            try { clip.setSelected(false, true); seq.videoTracks[dt].clips[nc.c].setSelected(true, true); } catch (eSel0) {}
            return "";
        }
        var inB = null, outB = null;
        try { inB = pi.getInPoint(); outB = pi.getOutPoint(); } catch (eIO) {}
        try { pi.setInPoint(clip.inPoint.seconds, 4); pi.setOutPoint(clip.outPoint.seconds, 4); } catch (eS) {}
        var tm = new Time(); tm.ticks = String(st);
        seq.videoTracks[dt].overwriteClip(pi, tm);
        try { if (inB) pi.setInPoint(inB.seconds, 4); if (outB) pi.setOutPoint(outB.seconds, 4); } catch (eR) {}
        for (at = 0; at < seq.audioTracks.numTracks; at++) {
            var atr = seq.audioTracks[at];
            for (ac = atr.clips.numItems - 1; ac >= 0; ac--) { var a = atr.clips[ac]; if (!audBefore[a.nodeId]) { try { a.remove(0, 0); } catch (eA) {} } }
        }
        var tr = seq.videoTracks[dt], ci = -1;
        for (var c = 0; c < tr.clips.numItems; c++) if (Math.abs(Number(tr.clips[c].start.ticks) - st) < info.tpf / 2) ci = c;
        if (ci < 0) return "place";
        var dup = tr.clips[ci];
        if (Math.abs(Number(dup.end.ticks) - en) > info.tpf / 2) { try { var te = new Time(); te.ticks = String(en); dup.end = te; } catch (eE) {} }
        /* multicam: switch it on like the original (the angle itself can't be read or set by script) */
        try { if (pi.isMulticamClip && pi.isMulticamClip()) { notes.multicam = (notes.multicam || 0) + 1; var qt = qs.getVideoTrackAt(dt), qi = qeItemFor(qt, ci, dup, info.tpf); if (qi && qi.setMulticam) qi.setMulticam(true); } } catch (eM) {}
        /* 3) same Motion / Opacity / effects (values + keyframes), in the same order */
        var oc = clip.components, dref = { t: dt, c: ci, clip: dup }, i, j;
        for (i = 0; i < oc.numItems; i++) {
            var src = oc[i];
            if (INTRINSIC[src.matchName]) {
                var dc = dup.components;
                for (j = 0; j < dc.numItems; j++) if (dc[j].matchName === src.matchName) { copyComp(src, dc[j]); break; }
                continue;
            }
            var fx = getVideoFx(src.displayName);
            if (!fx) { notes.missing = (notes.missing ? notes.missing + ", " : "") + src.displayName; continue; }
            var added = addVideoFxTo(seq, dref, info, qs, fx);
            if (added) { copyComp(src, added); if (/warp stabilizer|\uC548\uC815\uD654/i.test(src.displayName)) notes.stab = 1; }
            dup = seq.videoTracks[dt].clips[ci]; dref.clip = dup;
        }
        /* 4) waist line on screen -> the clip's source space (after its Motion) */
        var sw = seqToSource(dup, info, [0.5, waist]), wy = Math.max(0.02, Math.min(0.98, sw[1]));
        var crop = addVideoFxTo(seq, dref, info, qs, getVideoFx("Crop"));
        if (crop) { var top = prmByName(crop, "Top", "Crop"); try { top.setValue(wy * 100, 1); } catch (eC) {} } else notes.nocrop = 1;
        dup = seq.videoTracks[dt].clips[ci]; dref.clip = dup;
        var tf = addVideoFxTo(seq, dref, info, qs, getVideoFx("Transform"));
        if (!tf || !isTF(tf.matchName)) return "notf";
        var tt = transformTargets(tf), pv = [0.5, wy];
        try { tt.uni.setValue(false, 1); } catch (eU) {}
        try { tt.anchor.setValue(pv, 1); tt.pos.setValue(pv, 1); } catch (eP) {}
        try { tt.scale.setValue(amt * 100, 1); tt.sw.setValue(100, 1); } catch (eSc) {}
        bicubic(tt);
        notes.track = dt + 1;
        try { clip.setSelected(false, true); dup.setSelected(true, true); } catch (eSel) {}
        return "";
    }
    function legApply(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq), sel = selectedClips(seq);
        if (!sel.length) return "ERR|nosel";
        var qs = null;
        try { app.enableQE(); qs = qe.project.getActiveSequence(); } catch (e0) {}
        if (!qs) return "ERR|notf|noqe";
        var waist = Math.max(0.05, Math.min(0.95, Number(o.waist) || 0.55)), amt = Math.max(1, Math.min(1.3, Number(o.amt) || 1.08));
        var nodes = []; for (var k = 0; k < sel.length; k++) nodes.push(sel[k].clip.nodeId);
        var done = 0, fails = [], notes = {};
        for (var s = 0; s < nodes.length; s++) {
            var ref = findByNode(seq, nodes[s]); if (!ref) continue;
            var r = legOne(seq, info, qs, ref, waist, amt, notes);
            if (r) fails.push(r); else done++;
        }
        if (!done) return "ERR|" + (fails[0] || "place");
        return "OK|" + done + "|" + (notes.track || "") + "|" + (notes.added ? 1 : 0) + "|" + (notes.multicam || 0) + "|" + (notes.stab ? 1 : 0) + "|" + (notes.nocrop ? 1 : 0) + "|" + encodeURIComponent(notes.missing || "") + "|" + fails.length + "|" + (notes.nested || 0);
    }

    /* the panel's language decides how new bins / items are named; existing Korean-named ones are still found and reused */
    function setLang(l, on) {
        $.global.T0202_V3 = on ? 1 : 0; $.global.T0202_EN = on && l && l !== "ko" ? 1 : 0;
        return "OK";
    }
    function isEn() { return !!$.global.T0202_EN; }
    function binNamed(root, ko, en) {
        var i, k = null, e = null;
        for (i = 0; i < root.children.numItems; i++) if (root.children[i].type === 2) { if (root.children[i].name === ko) k = root.children[i]; if (root.children[i].name === en) e = root.children[i]; }
        return isEn() ? e || k || root.createBin(en) : k || e || root.createBin(ko);
    }

    function ping() { return "OK|" + app.version; }

    /* never let an exception escape as a bare "EvalScript error": report line + message instead */
    function safe(fn, name) {
        return function (a) {
            try { return fn(a); }
            catch (e) { lastErr = name + " L" + e.line + " " + e.message; return "ERR|ex|" + name + " L" + e.line + " " + e.message; }
        };
    }

    /* ---------- source tab v2 (2026-12-25, admin): insert a layer, then edit the selected one ----------
       file names say what a clip is: generated PNG "0202_<kind>_<ts>.png", library media "0202src_<kind>.<ext>".
       Adjustment layers are told apart by their effects (Noise = noise, Gaussian Blur = dreamy). */
    function srcKindOf(clip) {
        var pi = null, path = "", nm = "";
        try { pi = clip.projectItem; } catch (e0) {}
        if (pi) { try { path = pi.getMediaPath() || ""; } catch (e1) {} }
        nm = path.replace(/^.*[\\\/]/, "");
        if (pi && !path) { var cmM = /^(?:(?:0202 )?\uCEEC\uB7EC \uB9E4\uD2B8|Color Matte) (#[0-9a-f]{6})$/i.exec(pi.name); if (cmM) return { k: "matte", path: "", cm: cmM[1].toLowerCase() }; }
        try { if (clip.name === "soft(0202)") return { k: "soft", path: "", dup: 1 }; } catch (eN) {}
        var m = /^0202src_([a-z0-9]+)(?:-([a-z]\d))?\./i.exec(nm);   /* -x2 / -x3 = more snow or rain, -s2 / -s3 = smaller bokeh */
        if (m) return { k: m[1].toLowerCase(), path: path, vr: m[2] ? m[2].toLowerCase() : "" };
        m = /^0202_([a-z0-9]+)_/i.exec(nm);
        if (m) return { k: m[1].toLowerCase(), path: path };
        var adj = false;
        try { if (pi && typeof pi.isAdjustmentLayer === "function") adj = pi.isAdjustmentLayer(); } catch (e2) {}
        if (!adj && pi && /^(adjustment layer|\uC870\uC815 \uB808\uC774\uC5B4)/i.test(pi.name)) adj = true;
        if (!adj) return null;
        var k = "adj", mns = "";
        for (var i0 = 0; i0 < clip.components.numItems; i0++) mns += "|" + clip.components[i0].matchName;
        /* look sources (2026-12-26): adjustment layer + Premiere's own effects */
        if (/Spherize/.test(mns)) return { k: "fish", path: "" };   /* 어안렌즈 (2026-12-29) */
        if (/Unsharp/.test(mns) && /ADBE Tint/.test(mns)) return { k: "ht", path: "" };
        if (/ADBE Posterize/.test(mns)) return { k: "htink", path: "" };   /* 하프톤 2단계 (2.1.130: Tint는 따로) */
        if (/ADBE Tint/.test(mns) && /Brightness & Contrast/.test(mns) && !/Black & White/.test(mns)) return { k: "htpap", path: "" };   /* 하프톤 종이색 */   /* 하프톤 (2.1.129) */
        if (/Black & White/.test(mns) && /Brightness & Contrast/.test(mns)) return { k: "htbw", path: "" };   /* 하프톤 (2026-12-29) */
        if (/RGB_Split/.test(mns)) return { k: "rgb", path: "" };
        if (/Wonder_Glow/.test(mns)) return { k: "neon", path: "" };
        if (/Focus_Blur/.test(mns) && /Hue_Saturation/.test(mns)) return { k: "mini", path: "" };
        if (/Black & White/.test(mns)) return { k: "bw", path: "" };
        if (/ADBE Tint/.test(mns) && /Vignette/.test(mns)) return { k: "flash", path: "" };
        if (/ADBE Tint/.test(mns)) return { k: "movie", path: "" };
        for (var i = 0; i < clip.components.numItems; i++) {
            var mn = clip.components[i].matchName;
            if (/Noise/i.test(mn)) k = "noise";
            if (/Gaussian|Impact_Blur_FX/i.test(mn) && srcIsScreen(clip)) { k = "soft"; break; }
            if (/Gaussian|Impact_Blur_FX|Focus_Blur/i.test(mn)) { k = "dreamy"; break; }
        }
        return { k: k, path: "" };
    }
    /* 뽀샤시 = adjustment layer with Gaussian Blur in Screen mode (soft bloom) */
    function srcIsScreen(clip) {
        var op = srcComp(clip, /Opacity/);
        try { return op && Number(op.properties[1].getValue()) === 22; } catch (e) { return false; }
    }
    function srcSoftK(clip) {
        /* Premiere 26+ Gaussian Blur (AE.Impact_Blur_FX) is resolution-independent; the legacy one is in pixels */
        var c = srcComp(clip, /Gaussian|Impact_Blur_FX/);
        if (c && /Impact/.test(c.matchName)) return 1;
        var h = 1080; try { var sq = app.project.activeSequence; h = Math.min(Number(sq.frameSizeVertical), Number(sq.frameSizeHorizontal)) || 1080; } catch (e) {}
        return h / 1080 * 1.5;
    }
    function srcSoftSet(clip, v) {
        var p = srcBlurP(clip); if (!p) return "ERR|nofx";
        try { p.setValue(Math.round(Number(v) * srcSoftK(clip) * 10) / 10, 1); } catch (e) { return "ERR|" + e; }
        return "OK";
    }
    /* 어안렌즈: Spherize radius = half the short side at 100 % (the round mask PNG sits on top) */
    function srcFishBase() {
        var sq = app.project.activeSequence, m = 1080;
        try { m = Math.min(Number(sq.frameSizeVertical), Number(sq.frameSizeHorizontal)) || 1080; } catch (e) {}
        return m / 2;
    }
    function srcFishSet(clip, v) {
        var c = srcComp(clip, /Spherize/); if (!c) return "ERR|nofx";
        try { c.properties[0].setValue(Math.round(srcFishBase() * Number(v) / 100), 1); } catch (e) { return "ERR|" + e; }
        return "OK";
    }
    /* the lens frame moved or resized: move / scale every Spherize under the same span with it */
    function srcFishSync(seq, mask, v) {
        var st = Number(mask.start.ticks), en = Number(mask.end.ticks), n = 0;
        for (var t = 0; t < seq.videoTracks.numTracks; t++) {
            var tr = seq.videoTracks[t];
            for (var c = 0; c < tr.clips.numItems; c++) {
                var k = tr.clips[c];
                if (Number(k.end.ticks) <= st || Number(k.start.ticks) >= en) continue;
                var sp = srcComp(k, /Spherize/); if (!sp) continue;
                try {
                    var r0 = Number(sp.properties[0].getValue()) || srcFishBase();
                    sp.properties[0].setValue(Math.round(r0 * Number(v.s) / (Number(v.os) || 100)), 1);
                    sp.properties[1].setValue([0.5 + Number(v.x) / 100, 0.5 + Number(v.y) / 100], 1);
                    n++;
                } catch (e) {}
            }
        }
        return "OK|" + n;
    }
    /* 소스 지우기 (jjang 2026-12-29 "소스도 프리셋처럼 지울 수 있도록"): remove the selected source clip */
    function srcDel(o) {
        var seq = app.project.activeSequence; if (!seq) return "ERR|noseq";
        var id = o && o.id ? String(o.id) : "", n = 0;
        if (!id) { var kd = srcPick(seq); if (!kd) return "ERR|nosel"; id = kd.clip.nodeId; }
        for (var t = seq.videoTracks.numTracks - 1; t >= 0; t--) {
            var tr = seq.videoTracks[t];
            for (var c = tr.clips.numItems - 1; c >= 0; c--) {
                var k = tr.clips[c]; if (k.nodeId !== id) continue;
                /* 하프톤 = 3 layers: 소스 삭제 takes all of them */
                var kk = srcKindOf(k), grp = [];
                if (kk && /^(htdot|htbw|htpap)$/.test(kk.k)) grp = srcHtOver(seq, k, "htbw").concat(srcHtOver(seq, k, "htpap"), srcHtOver(seq, k, "htdot"));
                if (kk) { kk.clip = k; kk.t = t; var gq = srcGrp(seq, kk); if (gq) for (var gm in gq.m) grp.push({ clip: gq.m[gm] }); }
                for (var g = 0; g < grp.length; g++) { if (grp[g].clip.nodeId === id) continue; try { grp[g].clip.remove(false, false); n++; } catch (eG) {} }
                try { k.remove(false, false); n++; } catch (e) {}
                return "OK|" + n;
            }
        }
        return n ? "OK|" + n : "ERR|nosel";
    }
    function srcComp(clip, re) {
        for (var i = 0; i < clip.components.numItems; i++) if (re.test(clip.components[i].matchName)) return clip.components[i];
        return null;
    }
    /* blur / noise amount: Premiere 26+ effects (AE.Impact_*, AE.ADBE_Noise_FX) keep the value at index 2 */
    function srcBlurP(clip) {
        var c = srcComp(clip, /Focus_Blur/); if (c) return c.properties[2];
        c = srcComp(clip, /Gaussian|Impact_Blur_FX/); return c ? c.properties[/Impact/.test(c.matchName) ? 3 : 0] : null;
    }
    function srcNoiseP(clip) {
        var c = srcComp(clip, /Noise/); if (!c) return null;
        return c.properties[/_Noise_FX/.test(c.matchName) ? 2 : 0];
    }
    /* the old Noise (before 26) is far stronger than the new one at the same number: the panel's 양 follows the new one */
    function srcNoiseK(clip) { var c = srcComp(clip, /Noise/); return c && /_Noise_FX/.test(c.matchName) ? 1 : 0.25; }
    function srcNoiseSet(clip, v) { var nz = srcNoiseP(clip); if (!nz) return false; nz.setValue(Math.min(100, Number(v) * srcNoiseK(clip)), 1); return true; }
    function srcVal(p) { try { var v = p.getValue(); return typeof v === "number" ? Math.round(v * 10) / 10 : v; } catch (e) { return ""; } }
    /* the selected 0202 clip; loops (same media on the same track) come along */
    function srcPick(seq) {
        var sel = selectedClips(seq);
        for (var i = 0; i < sel.length; i++) {
            var kd = srcKindOf(sel[i].clip);
            if (kd) { kd.t = sel[i].t; kd.clip = sel[i].clip; return kd; }
        }
        return null;
    }
    function srcGroup(seq, kd) {
        var out = [kd.clip], tr = seq.videoTracks[kd.t];
        if (!kd.path) return out;
        for (var c = 0; c < tr.clips.numItems; c++) {
            var k = tr.clips[c];
            if (k.nodeId === kd.clip.nodeId) continue;
            var p = ""; try { p = k.projectItem.getMediaPath(); } catch (e) {}
            if (p === kd.path) out.push(k);
        }
        return out;
    }
    /* dreamy = adjustment layer (blur + Track Matte) with the glow PNG right above it */
    function srcPair(seq, kd) {
        var want = kd.k === "glow" ? "dreamy" : "glow", st = Number(kd.clip.start.ticks);
        var from = kd.k === "glow" ? kd.t - 1 : kd.t + 1, step = kd.k === "glow" ? -1 : 1;
        for (var t = from; t >= 0 && t < seq.videoTracks.numTracks; t += step) {
            var tr = seq.videoTracks[t];
            for (var c = 0; c < tr.clips.numItems; c++) {
                var k = tr.clips[c];
                if (Math.abs(Number(k.start.ticks) - st) > 1000) continue;
                var kk = srcKindOf(k);
                if (kk && kk.k === want) { kk.t = t; kk.clip = k; return kk; }
            }
        }
        return null;
    }
    function q(s) { return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"'; }
    /* scale that makes the media cover the whole frame (a 1080p source on a 4K or 9:16 sequence); the panel's 크기 is a % of this */
    function srcFill(k, info) {
        try {
            var m = k.projectItem.getProjectMetadata().match(/VideoInfo>\s*(\d+)\s*x\s*(\d+)/);
            if (m && +m[1] && +m[2]) return Math.max(info.w / +m[1], info.h / +m[2]) * 100;
        } catch (e) {}
        return 100;
    }
    function srcFit(k, info, fit) {
        var f = srcFill(k, info);
        /* 2.1.127 (jjang): 숏폼 안전영역 fits the frame's height, 롱폼 가이드 its width (no crop of the guide itself) */
        if (fit === "h" || fit === "w") try { var mm = k.projectItem.getProjectMetadata().match(/VideoInfo>\s*(\d+)\s*x\s*(\d+)/); if (mm && +mm[1] && +mm[2]) f = (fit === "h" ? info.h / +mm[2] : info.w / +mm[1]) * 100; } catch (eF) {}
        if (Math.abs(f - 100) < 0.5) return;
        var mo = srcComp(k, /Motion/); if (mo) try { mo.properties[1].setValue(f, 1); } catch (e) {}
    }
    /* extra scale so a layer turned by rot degrees still covers the whole frame */
    function srcCover(rot, info) {
        var a = Math.abs(Number(rot) || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        return Math.max((info.w * c + info.h * s) / info.w, (info.w * s + info.h * c) / info.h);
    }
    function srcRot(k) { var mo = srcComp(k, /Motion/); try { return mo ? Number(mo.properties[4].getValue()) || 0 : 0; } catch (e) { return 0; } }
    function srcScPct(k, info) { var mo = srcComp(k, /Motion/); try { return Number(mo.properties[1].getValue()) / (srcFill(k, info) * srcCover(srcRot(k), info)) * 100; } catch (e) { return 100; } }
    /* 하프톤 (2.1.132, jjang "크림 선택 / 하프톤 크기"): the 3 layers share one control box. Selecting the B&W or paper layer
       shows the dot layer's box; 종이색 goes to the paper layer's Tint. */
    function srcHtOver(seq, clip, want) {
        var st = Number(clip.start.ticks), out = [];
        for (var t = 0; t < seq.videoTracks.numTracks; t++) {
            var tr = seq.videoTracks[t];
            for (var c = 0; c < tr.clips.numItems; c++) {
                var k = tr.clips[c];
                if (Math.abs(Number(k.start.ticks) - st) > 1000) continue;
                var kk = srcKindOf(k); if (kk && kk.k === want) { kk.clip = k; kk.t = t; out.push(kk); }
            }
        }
        return out;
    }
    /* 2.1.135: old film / rain window = one box for the whole stack. Returns {g, m: {kind: clip}} or null */
    function srcGrp(seq, kd) {
        if (!kd || !/^(dust|scratch2|grain3|movie|bw|winrain|dreamy)$/.test(kd.k)) return null;
        var st = Number(kd.clip.start.ticks), m = {}, n = 0;
        for (var t = 0; t < seq.videoTracks.numTracks; t++) {
            var tr = seq.videoTracks[t];
            for (var c = 0; c < tr.clips.numItems; c++) {
                var k = tr.clips[c];
                if (Math.abs(Number(k.start.ticks) - st) > 1000) continue;
                var kk = srcKindOf(k); if (!kk || m[kk.k]) continue;
                m[kk.k] = k;
            }
        }
        if (m.winrain && m.dreamy && /^(winrain|dreamy)$/.test(kd.k)) return { g: "rainwinG", m: { winrain: m.winrain, blur: m.dreamy } };
        if (/^(winrain|dreamy)$/.test(kd.k)) return null;
        var all = ["dust", "scratch2", "grain3"], f = [], fi;
        for (fi = 0; fi < all.length; fi++) if (m[all[fi]]) f.push(all[fi]);
        if (f.length < 2 || !(m.movie || m.bw)) return null;
        var o = { g: m.bw ? "oldfilmbwG" : "oldfilmG", m: {} };
        for (fi = 0; fi < f.length; fi++) o.m[f[fi]] = m[f[fi]];
        if (m.bw) o.m.bw = m.bw; else o.m.movie = m.movie;
        return o;
    }
    function srcHtHub(seq, kd) {
        if (!kd || !/^(htbw|htpap)$/.test(kd.k)) return kd;
        var d = srcHtOver(seq, kd.clip, "htdot");
        return d.length ? d[0] : kd;
    }
    function srcSel() {
        var seq = app.project.activeSequence;
        if (!seq) return "{}";
        var kd = srcHtHub(seq, srcPick(seq));
        if (!kd) return "{}";
        var gp = srcGrp(seq, kd);
        if (gp) {
            var go = ['"k":' + q(gp.g), '"t":' + (kd.t + 1), '"id":' + q(kd.clip.nodeId), '"path":""'];
            for (var gk in gp.m) {
                if (gk === "blur") { var bp = srcBlurP(gp.m.blur); if (bp) { try { go.push('"g_blur":' + Math.round(Number(bp.getValue()) / srcSoftK(gp.m.blur) * 10) / 10); } catch (eB) {} } continue; }
                var gop = srcComp(gp.m[gk], /Opacity/); if (gop) go.push('"g_' + gk + '":' + srcVal(gop.properties[0]));
            }
            return "{" + go.join(",") + "}";
        }
        var clip = kd.clip, out = ['"k":' + q(kd.k), '"t":' + (kd.t + 1), '"id":' + q(clip.nodeId), '"path":' + q(kd.path)];
        var op = srcComp(clip, /Opacity/), mo = srcComp(clip, /Motion/);
        if (op) { out.push('"op":' + srcVal(op.properties[0])); out.push('"bl":' + srcVal(op.properties[1])); }
        if (mo) { out.push('"sc":' + Math.round(srcScPct(clip, seqInfo(seq)) * 10) / 10); out.push('"rot":' + Math.round(srcRot(clip) * 10) / 10); }
        if (kd.vr !== undefined) out.push('"var":"' + kd.vr + '"');
        if (kd.cm) out.push('"cm":' + q(kd.cm));
        if (kd.k === "fish") { var sz0 = srcComp(clip, /Spherize/); if (sz0) { try { out.push('"bulge":' + Math.round(Number(sz0.properties[0].getValue()) / srcFishBase() * 1000) / 10); } catch (eF) {} } }
        if (kd.k === "ht") { var us0 = srcComp(clip, /Unsharp/); if (us0) out.push('"sharp":' + srcVal(us0.properties[1])); }
        if (kd.k === "rgb") { var rs0 = srcComp(clip, /RGB_Split/); if (rs0) out.push('"split":' + srcVal(rs0.properties[2])); }
        if (kd.k === "dreamy") { var gb0 = srcBlurP(clip); if (gb0) out.push('"blur":' + srcVal(gb0)); }
        if (kd.k === "soft") { var gb1 = srcBlurP(clip); if (gb1) { try { out.push('"blur":' + Math.round(Number(gb1.getValue()) / srcSoftK(clip) * 10) / 10); } catch (eS) {} } }
        var tn = srcComp(clip, /Tint/);
        if (!tn && kd.k === "htdot") { var hp0 = srcHtOver(seq, clip, "htpap"); if (hp0.length) tn = srcComp(hp0[0].clip, /Tint/); }
        if (tn) { try { var cv = tn.properties[1].getColorValue(); out.push('"tint":[' + cv[1] + "," + cv[2] + "," + cv[3] + "]"); } catch (eT) {} }
        var nz = srcNoiseP(clip);
        if (nz) { try { out.push('"nz":' + Math.round(Number(nz.getValue()) / srcNoiseK(clip) * 10) / 10); } catch (eN) {} }
        var pr = (kd.k === "glow" || kd.k === "dreamy") ? srcPair(seq, kd) : null;
        var adj = kd.k === "dreamy" ? clip : pr ? pr.clip : null, glow = kd.k === "glow" ? clip : pr ? pr.clip : null;
        if (adj && kd.k === "glow") { var gb = srcBlurP(adj); if (gb) out.push('"blur":' + srcVal(gb)); }
        if (glow) { var go = srcComp(glow, /Opacity/); if (go) out.push('"gop":' + srcVal(go.properties[0])); var gp = ""; try { gp = glow.projectItem.getMediaPath(); } catch (eG) {} out.push('"gpath":' + q(gp)); }
        try { app.enableQE(); var qc = srcQe(seq, kd.t, clip); if (qc) out.push('"sp":' + Math.round(Number(qc.speed) * 100)); } catch (eS) {}
        return "{" + out.join(",") + "}";
    }
    function srcQe(seq, t, clip) {
        var qt = qe.project.getActiveSequence().getVideoTrackAt(t), st = Number(clip.start.ticks);
        for (var i = 0; i < qt.numItems; i++) {
            var it = qt.getItemAt(i);
            if (!it || it.type === "Empty") continue;
            var s = -1; try { s = Number(it.start.ticks); } catch (e) {}
            if (Math.abs(s - st) < 1000) return it;
        }
        return null;
    }
    function srcBlend(clip, v) {
        var op = srcComp(clip, /Opacity/);
        if (op) try { op.properties[1].setValue(Number(v), 1); } catch (e) {}
    }
    /* change one value on the selected 0202 clip (and its loops) */
    function srcSet(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var kd = srcHtHub(seq, srcPick(seq));
        if (!kd) return "ERR|nosel";
        var v = o.v, i, list;
        if (/^g_/.test(String(o.what))) {
            var gp = srcGrp(seq, kd), gk = String(o.what).slice(2), gc = gp && gp.m[gk];
            if (!gc) return "ERR|nosel";
            if (gk === "blur") return srcSoftSet(gc, Number(v));
            /* the layer may be tiled (loops): every clip of the same file inside the selected span */
            var gpth = ""; try { gpth = gc.projectItem.getMediaPath(); } catch (eGp) {}
            var g0 = Number(gc.start.ticks), g1 = Number(kd.clip.end.ticks), gn = 0;
            for (var gt = 0; gt < seq.videoTracks.numTracks; gt++) {
                var gtr = seq.videoTracks[gt];
                for (var gi = 0; gi < gtr.clips.numItems; gi++) {
                    var gx = gtr.clips[gi], gs = Number(gx.start.ticks);
                    if (gx.nodeId !== gc.nodeId && (!gpth || gs < g0 - 1000 || gs >= g1)) continue;
                    if (gx.nodeId !== gc.nodeId) { var gxp = ""; try { gxp = gx.projectItem.getMediaPath(); } catch (eGx) {} if (gxp !== gpth) continue; }
                    var gop = srcComp(gx, /Opacity/); if (gop) { gop.properties[0].setValue(Number(v), 1); gn++; }
                }
            }
            return "OK|" + gn;
        }
        if (o.what === "bulge" && kd.k === "fish") return srcFishSet(kd.clip, Number(v));
        if (o.what === "fishsync") return srcFishSync(seq, kd.clip, v);
        if (o.what === "cm") return cmSwap(seq, kd, v, o.dir ? decodeURIComponent(o.dir) : "");
        if (o.what === "blur" && kd.k === "soft") return srcSoftSet(kd.clip, v);
        if ((o.what === "blur" || o.what === "focus") && kd.k === "dreamy") return srcDreamSet(kd.clip, o.what, Number(v));
        if (o.what === "gop" || o.what === "gpath" || o.what === "blur" || o.what === "focus") {
            var pr = (kd.k === "glow" || kd.k === "dreamy") ? srcPair(seq, kd) : null;
            var adj = kd.k === "dreamy" ? kd : pr && pr.k === "dreamy" ? pr : null, glow = kd.k === "glow" ? kd : pr && pr.k === "glow" ? pr : null;
            if (o.what === "blur" || o.what === "focus") { if (!adj) return "ERR|pair"; return srcDreamSet(adj.clip, o.what, Number(v)); }
            if (!glow) return "ERR|pair";
            kd = glow; o.what = o.what === "gop" ? "op" : "path";
        }
        if (o.what === "path") {
            var np = decodeURIComponent(v), f = new File(np);
            if (!f.exists) return "ERR|file";
            var pi = kd.clip.projectItem;
            try { pi.changeMediaPath(f.fsName, true); } catch (eP) { return "ERR|swap:" + eP; }
            srcNice(pi, f);   /* keep the "(0202)" name after a swap */
            return "OK";
        }
        list = srcGroup(seq, kd);
        if (o.what === "tint" && kd.k === "htdot") { list = []; var hp1 = srcHtOver(seq, kd.clip, "htpap"); for (i = 0; i < hp1.length; i++) list.push(hp1[i].clip); }
        for (i = 0; i < list.length; i++) {
            var k = list[i];
            if (o.what === "op") { var op = srcComp(k, /Opacity/); if (op) op.properties[0].setValue(Number(v), 1); }
            else if (o.what === "sc") { var mo = srcComp(k, /Motion/), inf = seqInfo(seq); if (mo) mo.properties[1].setValue(Number(v) * srcFill(k, inf) * srcCover(srcRot(k), inf) / 100, 1); }
            else if (o.what === "rot") { var mo2 = srcComp(k, /Motion/), inf2 = seqInfo(seq); if (mo2) { var pc = srcScPct(k, inf2); mo2.properties[4].setValue(Number(v), 1); mo2.properties[1].setValue(pc * srcFill(k, inf2) * srcCover(Number(v), inf2) / 100, 1); } }
            else if (o.what === "tint") { var tn = srcComp(k, /Tint/); if (tn) tn.properties[1].setColorValue(255, v[0], v[1], v[2], 1); }
            else if (o.what === "nz") srcNoiseSet(k, v);
            else if (o.what === "split") srcSetV(srcComp(k, /RGB_Split/), 2, Number(v));
            else if (o.what === "sharp") srcSetV(srcComp(k, /Unsharp/), 1, Number(v));
        }
        if (o.what === "sp") return srcSpeed(seq, kd, list, Number(v) / 100);
        if (o.what === "var") {
            /* 양: another pre-mixed file (0202src_<kind>-x2.mp4 …), tiled over the same span with the same look and speed */
            var af = new File(decodeURIComponent(v)); if (!af.exists) return "ERR|file";
            var bin = srcBin(), it2 = null, b2;
            for (b2 = bin.children.numItems - 1; b2 >= 0 && !it2; b2--) { try { if (new File(bin.children[b2].getMediaPath()).fsName === af.fsName) it2 = bin.children[b2]; } catch (eM) {} }
            if (!it2) { app.project.importFiles([af.fsName], true, bin, false); for (b2 = bin.children.numItems - 1; b2 >= 0 && !it2; b2--) { try { if (new File(bin.children[b2].getMediaPath()).fsName === af.fsName) it2 = bin.children[b2]; } catch (eM2) {} } }
            if (!it2) return "ERR|import";
            try { if (it2.isOffline()) it2.changeMediaPath(af.fsName, true); } catch (eOf) {}
            srcNice(it2, af);
            /* a still (paper sheet) is hours long: cut it to the span first or overwriteClip wipes the track */
            if (/\.(jpe?g|png)$/i.test(af.name)) {
                var s0 = Infinity, e0 = 0;
                for (var li = 0; li < list.length; li++) { s0 = Math.min(s0, Number(list[li].start.ticks)); e0 = Math.max(e0, Number(list[li].end.ticks)); }
                try { it2.setInPoint(0, 4); it2.setOutPoint((e0 - s0) / TPS, 4); } catch (eIO) {}
                return srcSpeed(seq, kd, list, 1, it2);
            }
            var sp0 = 1; try { app.enableQE(); var q0 = srcQe(seq, kd.t, kd.clip); if (q0 && q0.speed) sp0 = Number(q0.speed) || 1; } catch (eQ) {}
            return srcSpeed(seq, kd, list, sp0, it2);
        }
        return "OK";
    }
    /* 꿈결: Focus Blur (Premiere 26+) keeps the middle sharp; older versions get a soft Gaussian Blur */
    function srcDreamSet(clip, what, v) {
        var fb = srcComp(clip, /Focus_Blur/);
        if (what === "focus") {
            if (!fb) return "OK";
            var w = Math.max(10, Math.min(95, 100 - v * 0.7));
            try { fb.properties[7].setValue(w, 1); fb.properties[8].setValue(w, 1); } catch (e) {}
            return "OK";
        }
        var p = srcBlurP(clip);
        if (!p) return "ERR|nofx";
        p.setValue(fb ? v : Math.round(v * 0.4), 1);
        return "OK";
    }
    function srcSetC(p, hex) { try { p.setColorValue(255, parseInt(hex.substr(0, 2), 16), parseInt(hex.substr(2, 2), 16), parseInt(hex.substr(4, 2), 16), 1); } catch (e) {} }
    function srcSetV(c, i, v) { try { if (c) c.properties[i].setValue(v, 1); } catch (e) {} }
    function srcLookInit(clip, k) {
        var tn = srcComp(clip, /ADBE Tint/), vg = srcComp(clip, /Vignette/), fb = srcComp(clip, /Focus_Blur/), hs = srcComp(clip, /Hue_Saturation/), wg = srcComp(clip, /Wonder_Glow/), rs = srcComp(clip, /RGB_Split/);
        if (k === "flash" && tn) { srcSetC(tn.properties[0], "2a1d14"); srcSetC(tn.properties[1], "f4e4c4"); srcSetV(tn, 2, 85); srcSetV(vg, 2, 70); srcSetV(vg, 9, 70); }
        if (k === "movie" && tn) { srcSetC(tn.properties[0], "0d3a44"); srcSetC(tn.properties[1], "ffb26b"); srcSetV(tn, 2, 30); }
        if (k === "mini") { srcSetV(fb, 2, 60); srcSetV(fb, 7, 100); srcSetV(fb, 8, 34); srcSetV(fb, 11, 70); srcSetV(fb, 13, 0); srcSetV(hs, 5, 30); }
        if (k === "neon") { srcSetV(wg, 2, 90); srcSetV(wg, 4, 70); srcSetV(wg, 11, 60); }
        if (k === "rgb") srcSetV(rs, 2, 8);
        if (k === "htink") { var pz = srcComp(clip, /ADBE Posterize/); srcSetV(pz, 0, 2); }
        if (k === "htpap" && tn) { srcSetC(tn.properties[0], "17171a"); srcSetC(tn.properties[1], "ebe4d2"); srcSetV(tn, 2, 100); }
        if (k === "htbw") { var bc = srcComp(clip, /Brightness & Contrast/); srcSetV(bc, 0, 12); srcSetV(bc, 1, 15); }
        if (k === "ht") { var us = srcComp(clip, /Unsharp/); srcSetV(us, 1, 300); srcSetV(us, 2, 2); srcSetV(us, 3, 0); }
        return "OK|" + k;
    }
    function srcFxInit(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var kd = srcPick(seq);
        if (!kd) return "ERR|nosel";
        var clip = kd.clip;
        if (o.k === "noise") return srcNoiseSet(clip, o.v) ? "OK" : "ERR|nofx";
        if (/^(bw|flash|movie|mini|neon|rgb|ht|htink|htpap|htbw)$/.test(o.k)) return srcLookInit(clip, o.k);
        if (o.k === "fish") return srcFishSet(clip, o.v || 100);
        if (o.k === "winblur") {   /* 비 유리창: the scene behind the glass, out of focus */
            var wg0 = srcComp(clip, /Gaussian|Impact_Blur_FX/); if (!wg0) return "ERR|nofx";
            try { if (!/Impact/.test(wg0.matchName)) wg0.properties[2].setValue(true, 1); } catch (eW) {}
            srcSoftSet(clip, 35); return "OK|winblur";
        }
        if (o.k === "soft") {
            var sg = srcComp(clip, /Gaussian|Impact_Blur_FX/); if (!sg) return "ERR|nofx";
            try { if (!/Impact/.test(sg.matchName)) sg.properties[2].setValue(true, 1); } catch (eE) {}
            srcSoftSet(clip, o.v);
            var sop = srcComp(clip, /Opacity/);
            if (sop) { try { sop.properties[0].setValue(o.op !== undefined ? Number(o.op) : 70, 1); sop.properties[1].setValue(22, 1); } catch (eO) {} }
            return "OK|soft";
        }
        var fb = srcComp(clip, /Focus_Blur/);
        if (fb) {
            try { fb.properties[2].setValue(Number(o.v), 1); fb.properties[11].setValue(60, 1); fb.properties[13].setValue(0, 1); } catch (e) {}
            srcDreamSet(clip, "focus", 50);
            return "OK|focus";
        }
        var gb = srcComp(clip, /Gaussian/);
        if (!gb) return "ERR|nofx";
        var imp = /Impact/.test(gb.matchName);
        try { gb.properties[imp ? 3 : 0].setValue(Math.round(Number(o.v) * 0.4), 1); if (!imp) gb.properties[2].setValue(true, 1); } catch (e2) {}
        return "OK|gauss";
    }
    /* speed: QE speed on every loop, then lay them end to end again over the same span */
    function srcSpeed(seq, kd, list, sp, newItem) {
        if (!(sp > 0.05)) return "ERR|sp";
        app.enableQE();
        var st = Infinity, en = 0, i, tr = seq.videoTracks[kd.t], info = seqInfo(seq), item = newItem || kd.clip.projectItem;
        for (i = 0; i < list.length; i++) { st = Math.min(st, Number(list[i].start.ticks)); en = Math.max(en, Number(list[i].end.ticks)); }
        var keep = srcKeep(kd.clip);
        for (i = list.length - 1; i >= 0; i--) { try { list[i].remove(false, false); } catch (eR) {} }
        var pos = st, guard = 0, last = null;
        while (pos < en - info.tpf / 2 && guard++ < 60) {
            var tm = new Time(); tm.ticks = String(pos);
            tr.overwriteClip(item, tm);
            var k = null;
            for (var c = 0; c < tr.clips.numItems; c++) if (Math.abs(Number(tr.clips[c].start.ticks) - pos) < info.tpf / 2) k = tr.clips[c];
            if (!k) break;
            if (Math.abs(sp - 1) > 0.001) { try { var qc = srcQe(seq, kd.t, k); if (qc) qc.setSpeed(sp, "", false, false, false); } catch (eQ) {} }
            for (var c2 = 0; c2 < tr.clips.numItems; c2++) if (Math.abs(Number(tr.clips[c2].start.ticks) - pos) < info.tpf / 2) k = tr.clips[c2];
            srcRestore(k, keep);
            last = k;
            var e2 = Number(k.end.ticks);
            if (!(e2 > pos)) break;
            pos = e2;
        }
        if (last && Number(last.end.ticks) > en) { try { var te = new Time(); te.ticks = String(en); last.end = te; } catch (eE) {} }
        if (last) try { last.setSelected(true, true); } catch (eS) {}
        return "OK|" + guard;
    }
    function srcKeep(clip) {
        var o = {}, op = srcComp(clip, /Opacity/), mo = srcComp(clip, /Motion/), tn = srcComp(clip, /Tint/);
        if (op) { o.op = srcVal(op.properties[0]); o.bl = srcVal(op.properties[1]); }
        if (mo) { o.sc = srcVal(mo.properties[1]); o.rot = srcVal(mo.properties[4]); }
        if (tn) try { var cv = tn.properties[1].getColorValue(); o.tint = [cv[1], cv[2], cv[3]]; } catch (e) {}
        return o;
    }
    function srcRestore(k, o) {
        var op = srcComp(k, /Opacity/), mo = srcComp(k, /Motion/);
        if (op && o.op !== undefined) { try { op.properties[0].setValue(o.op, 1); op.properties[1].setValue(o.bl, 1); } catch (e) {} }
        if (mo && o.sc !== undefined) try { mo.properties[1].setValue(o.sc, 1); if (o.rot) mo.properties[4].setValue(o.rot, 1); } catch (e2) {}
        if (o.tint) {
            try {
                var seq = app.project.activeSequence, info = seqInfo(seq), ref = null;
                for (var t = 0; t < seq.videoTracks.numTracks && !ref; t++) for (var c = 0; c < seq.videoTracks[t].clips.numItems; c++) if (seq.videoTracks[t].clips[c].nodeId === k.nodeId) { ref = { t: t, c: c }; break; }
                var tc = ref ? addVideoFxTo(seq, ref, info, qe.project.getActiveSequence(), getVideoFx("Tint")) : null;
                if (tc) { tc.properties[2].setValue(100, 1); tc.properties[0].setColorValue(255, 0, 0, 0, 1); tc.properties[1].setColorValue(255, o.tint[0], o.tint[1], o.tint[2], 1); }
            } catch (e3) {}
        }
    }
    /* jjang 2026-12-26: sources 0202 made itself are named "src_paper(0202)" / "cine(0202)" in the project and on the timeline
       (the panel still recognises them by file name, so renaming the item changes nothing else) */
    function srcNice(item, f) {
        var nm = String(f.name), m = /^0202src_(.+)\.[a-z0-9]+$/i.exec(nm), out = null;
        if (m) out = "src_" + m[1] + "(0202)";
        else { m = /^0202_([a-z0-9]+)_/i.exec(nm); if (m) out = m[1] + "(0202)"; }
        if (out && item && item.name !== out) { try { item.name = out; } catch (e) {} }
    }
    /* place library media / PNG; video shorter than the span is laid end to end */
    function srcPut(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq), f = new File(decodeURIComponent(o.path));
        if (!f.exists) return "ERR|file";
        var rg = srcRange(seq, info, o);
        if (o.whole) { for (var s0 = 0; s0 < rg.sel.length; s0++) { try { rg.sel[s0].clip.setSelected(false, true); } catch (eD) {} } rg.sel = []; }
        if (o.aboveT) rg.ref = o.aboveT - 1;
        var tk = pickTrack(seq, rg, o.where || "above");
        if (!tk) return "ERR|notrack";
        var bin = srcBin(), item = null, b;
        for (b = bin.children.numItems - 1; b >= 0 && !item; b--) { try { if (new File(bin.children[b].getMediaPath()).fsName === f.fsName) item = bin.children[b]; } catch (eM) {} }
        if (!item) {
            app.project.importFiles([f.fsName], true, bin, false);
            for (b = bin.children.numItems - 1; b >= 0 && !item; b--) { try { if (new File(bin.children[b].getMediaPath()).fsName === f.fsName) item = bin.children[b]; } catch (eM2) {} }
        }
        if (!item) return "ERR|import";
        try { if (item.isOffline()) item.changeMediaPath(f.fsName, true); } catch (eOf) {}   /* the file was deleted and fetched again */
        srcNice(item, f);
        var tr = seq.videoTracks[tk.t], pos = rg.st, first = null, last = null, guard = 0;
        while (pos < rg.en - info.tpf / 2 && guard++ < 60) {
            var tm = new Time(); tm.ticks = String(pos);
            tr.overwriteClip(item, tm);
            var k = null;
            for (var c = 0; c < tr.clips.numItems; c++) if (Math.abs(Number(tr.clips[c].start.ticks) - pos) < info.tpf / 2) k = tr.clips[c];
            if (!k) break;
            srcFit(k, info, o.fit);
            if (o.blend) srcBlend(k, o.blend);
            if (o.op !== undefined && o.op !== null) { var op = srcComp(k, /Opacity/); if (op) try { op.properties[0].setValue(Number(o.op), 1); } catch (eO) {} }
            if (!first) first = k;
            last = k;
            var e2 = Number(k.end.ticks);
            if (!(e2 > pos)) break;
            if (!o.loop || /\.(jpe?g|png|gif|tiff?|psd)$/i.test(f.name)) { pos = rg.en; break; }   /* a still is one clip stretched to the range, never tiled */
            pos = e2;
        }
        if (!last) return "ERR|place";
        if (Math.abs(Number(last.end.ticks) - rg.en) > info.tpf / 2) { try { var te = new Time(); te.ticks = String(rg.en); last.end = te; } catch (eE) {} }
        for (var s = 0; s < rg.sel.length; s++) { try { rg.sel[s].clip.setSelected(false, true); } catch (eS) {} }
        for (var c3 = 0; c3 < tr.clips.numItems; c3++) { var k3 = tr.clips[c3]; try { k3.setSelected(k3.nodeId === first.nodeId, true); } catch (eS2) {} }
        return "OK|" + (tk.t + 1) + "|" + (tk.added ? 1 : 0) + "|" + first.nodeId + "|" + rg.st + "|" + rg.en;
    }
    /* adjustment layer for noise / dreamy (reuses srcAdjust's search); optional exact span */
    /* no adjustment layer in the project: import the tiny bundled project (one sequence holding one adjustment layer),
       keep the layer in the 0202 bin and drop the sequence */
    function srcImportAdj(seq, path) {
        var f = new File(path);
        if (!f.exists) return null;
        var bin = srcBin(), before = {}, j, s = null;
        for (j = 0; j < app.project.sequences.numSequences; j++) before[app.project.sequences[j].sequenceID] = 1;
        try { app.project.importFiles([f.fsName], true, bin, false); } catch (e) { return null; }
        for (j = 0; j < app.project.sequences.numSequences; j++) { var q2 = app.project.sequences[j]; if (!before[q2.sequenceID]) s = q2; }
        var item = null;
        if (s) {
            try { item = s.videoTracks[0].clips[0].projectItem; } catch (e2) {}
            try { app.project.deleteSequence(s); } catch (e3) {}
        }
        try { if (app.project.activeSequence !== seq) app.project.openSequence(seq.sequenceID); } catch (e4) {}
        if (item) { try { item.moveBin(bin); } catch (e5) {} }
        return item || findAdj(app.project.rootItem);
    }
    function srcAdj2(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq), item = findAdj(app.project.rootItem);
        if (!item && o.adjProj) item = srcImportAdj(seq, decodeURIComponent(o.adjProj));
        if (!item) return "ERR|noadj";
        var rg = srcRange(seq, info, o);
        if (o.whole) { for (var s0 = 0; s0 < rg.sel.length; s0++) { try { rg.sel[s0].clip.setSelected(false, true); } catch (eD) {} } rg.sel = []; }
        var tk = pickTrack(seq, rg, o.where || "above");
        if (!tk) return "ERR|notrack";
        var clip = placeItem(seq, info, item, rg, tk);
        if (!clip) return "ERR|place";
        srcFit(clip, info);
        return "OK|" + (tk.t + 1) + "|" + (tk.added ? 1 : 0) + "|" + clip.nodeId + "|" + rg.st + "|" + rg.en;
    }
    /* 뽀샤시 2.1.114 (jjang: "복제한 영상레이어에 가우시안에 노출올려서 스크린하고 불투명도 낮춰서"):
       copy the footage under the playhead onto a free track above it, same span; the panel then adds Gaussian Blur +
       Brightness and srcFxInit sets Screen + low opacity. The copy's own audio is removed again. */
    function srcSoftDup(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq), ph = Number(seq.getPlayerPosition().ticks), src = null, srcT = -1;
        for (var t = seq.videoTracks.numTracks - 1; t >= 0 && !src; t--) {
            var tr = seq.videoTracks[t];
            for (var c = 0; c < tr.clips.numItems; c++) {
                var k = tr.clips[c];
                if (Number(k.start.ticks) > ph || Number(k.end.ticks) <= ph) continue;
                var mp = ""; try { mp = k.projectItem ? k.projectItem.getMediaPath() : ""; } catch (eM) {}
                if (!mp || srcKindOf(k)) continue;
                src = k; srcT = t; break;
            }
        }
        if (!src) return "ERR|nosrc";
        var pi = src.projectItem, rg = { st: Number(src.start.ticks), en: Number(src.end.ticks), sel: [], ref: srcT };
        var tk = pickTrack(seq, rg, "aboveTop");
        if (!tk) return "ERR|notrack";
        var had = {};
        for (var a = 0; a < seq.audioTracks.numTracks; a++) { var at = seq.audioTracks[a]; for (var ac = 0; ac < at.clips.numItems; ac++) had[at.clips[ac].nodeId] = 1; }
        var oi = null, oo = null; try { oi = pi.getInPoint(); oo = pi.getOutPoint(); } catch (eI) {}
        try { pi.setInPoint(src.inPoint.seconds, 4); pi.setOutPoint(src.outPoint.seconds, 4); } catch (eS) {}
        var clip = null; try { clip = placeItem(seq, info, pi, rg, tk); } catch (eP) {}
        try { if (oi) pi.setInPoint(oi.seconds, 4); if (oo) pi.setOutPoint(oo.seconds, 4); } catch (eR) {}
        /* the copy brings its audio along: take that audio back out (only clips that were not there before) */
        for (var a2 = 0; a2 < seq.audioTracks.numTracks; a2++) {
            var at2 = seq.audioTracks[a2];
            for (var ac2 = at2.clips.numItems - 1; ac2 >= 0; ac2--) { var ak = at2.clips[ac2]; if (!had[ak.nodeId]) { try { ak.remove(false, false); } catch (eU) {} } }
        }
        if (!clip) return "ERR|place";
        try { clip.name = "soft(0202)"; } catch (eN) {}
        try { var sm = srcComp(src, /Motion/), dm = srcComp(clip, /Motion/); for (var j = 0; j < sm.properties.numItems; j++) { try { if (!sm.properties[j].isTimeVarying()) dm.properties[j].setValue(sm.properties[j].getValue(), 1); } catch (eJ) {} } } catch (eMo) {}
        return "OK|" + (tk.t + 1) + "|" + (tk.added ? 1 : 0) + "|" + clip.nodeId + "|" + rg.st + "|" + rg.en;
    }
    function srcSelect(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        for (var t = 0; t < seq.videoTracks.numTracks; t++) {
            var tr = seq.videoTracks[t];
            for (var c = 0; c < tr.clips.numItems; c++) { var k = tr.clips[c]; try { k.setSelected(k.nodeId === o.id, true); } catch (e) {} }
        }
        return "OK";
    }
    /* real Premiere Color Matte (jjang 2026-12-26: "이미지말고 실제 프리미어 컬러매트"). Scripting can't make one,
       so import a tiny FCP XML whose one clip is a Color generator; Premiere brings it in as a Color Matte item.
       One project item per colour, named "0202 컬러 매트 #rrggbb"; the XML's sequence is deleted. */
    var CM_NAME = "\uCEEC\uB7EC \uB9E4\uD2B8 ";   /* jjang 2026-12-26: Premiere's own items carry no "0202" */
    function cmFind(item, nm) {
        for (var i = 0; i < item.children.numItems; i++) {
            var it = item.children[i];
            if (it.type === 2) { var r = cmFind(it, nm); if (r) return r; continue; }
            if (it.name === nm) return it;
        }
        return null;
    }
    function cmItem(seq, hex, dirPath) {
        hex = String(hex).toLowerCase();
        if (!/^#[0-9a-f]{6}$/.test(hex)) return null;
        var nm = (isEn() ? "Color Matte " : CM_NAME) + hex, bin = srcBin(), item = cmFind(app.project.rootItem, nm) || cmFind(app.project.rootItem, (isEn() ? CM_NAME : "Color Matte ") + hex);
        if (item) return item;
        var info = seqInfo(seq), dir = new Folder(dirPath || Folder.temp.fsName);
        if (!dir.exists) dir.create();
        var f = new File(dir.fsName + "/0202_cm_" + hex.substr(1) + ".xml");
        var r = parseInt(hex.substr(1, 2), 16), g = parseInt(hex.substr(3, 2), 16), b = parseInt(hex.substr(5, 2), 16);
        var x = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="4"><sequence id="s1"><name>0202_cm_tmp</name><duration>90</duration>' +
            '<rate><timebase>30</timebase><ntsc>FALSE</ntsc></rate><media><video><format><samplecharacteristics><width>' + info.w + '</width><height>' + info.h + '</height></samplecharacteristics></format>' +
            '<track><generatoritem id="g1"><name>' + nm + '</name><duration>90</duration><rate><timebase>30</timebase><ntsc>FALSE</ntsc></rate>' +
            '<start>0</start><end>90</end><in>0</in><out>90</out><enabled>TRUE</enabled><anamorphic>FALSE</anamorphic><alphatype>none</alphatype>' +
            '<effect><name>Color</name><effectid>Color</effectid><effectcategory>Matte</effectcategory><effecttype>generator</effecttype><mediatype>video</mediatype>' +
            '<parameter><parameterid>fillcolor</parameterid><name>Color</name><value><alpha>255</alpha><red>' + r + '</red><green>' + g + '</green><blue>' + b + '</blue></value></parameter>' +
            '</effect></generatoritem></track></video></media></sequence></xmeml>';
        f.encoding = "UTF-8"; f.lineFeed = "Unix";
        if (!f.open("w")) return null;
        f.write(x); f.close();
        var before = {}, j, s = null;
        for (j = 0; j < app.project.sequences.numSequences; j++) before[app.project.sequences[j].sequenceID] = 1;
        try { app.project.importFiles([f.fsName], true, bin, false); } catch (e) { return null; }
        for (j = 0; j < app.project.sequences.numSequences; j++) { var q2 = app.project.sequences[j]; if (!before[q2.sequenceID]) s = q2; }
        if (s) {
            try { item = s.videoTracks[0].clips[0].projectItem; } catch (e2) {}
            try { app.project.deleteSequence(s); } catch (e3) {}
        }
        try { if (app.project.activeSequence !== seq) app.project.openSequence(seq.sequenceID); } catch (e4) {}
        if (!item) item = cmFind(app.project.rootItem, nm);
        if (item) { try { item.moveBin(bin); } catch (e5) {} }
        try { f.remove(); } catch (e6) {}
        return item;
    }
    /* a still/generator item lasts hours: give it the span's length first, or overwriteClip would wipe the rest of the track */
    function cmFitLen(item, info, rg) {
        try { item.setInPoint(0, 4); } catch (e0) {}
        try { item.setOutPoint((rg.en - rg.st) / TPS, 4); } catch (e1) {}
    }
    function srcCm(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var info = seqInfo(seq), item = cmItem(seq, o.hex, o.dir ? decodeURIComponent(o.dir) : "");
        if (!item) return "ERR|import";
        seq = app.project.activeSequence;
        var rg = srcRange(seq, info, o);
        if (o.whole) { for (var s0 = 0; s0 < rg.sel.length; s0++) { try { rg.sel[s0].clip.setSelected(false, true); } catch (eD) {} } rg.sel = []; }
        var tk = pickTrack(seq, rg, o.where || "above");
        if (!tk) return "ERR|notrack";
        cmFitLen(item, info, rg);
        var clip = placeItem(seq, info, item, rg, tk);
        if (!clip) return "ERR|place";
        return "OK|" + (tk.t + 1) + "|" + (tk.added ? 1 : 0) + "|" + clip.nodeId + "|" + rg.st + "|" + rg.en;
    }
    /* new colour = the same span on the same track gets the matte item of that colour; opacity, blend and motion carry over */
    function cmSwap(seq, kd, hex, dirPath) {
        var info = seqInfo(seq), old = kd.clip, st = Number(old.start.ticks), en = Number(old.end.ticks), t = kd.t;
        var keep = [];
        var op = srcComp(old, /Opacity/), mo = srcComp(old, /Motion/);
        if (op) for (var a = 0; a < 2; a++) { try { keep.push(["o", a, op.properties[a].getValue()]); } catch (e0) {} }
        if (mo) for (var m = 0; m < mo.properties.numItems; m++) { try { if (!mo.properties[m].isTimeVarying()) keep.push(["m", m, mo.properties[m].getValue()]); } catch (e1) {} }
        var item = cmItem(seq, hex, dirPath);
        if (!item) return "ERR|import";
        seq = app.project.activeSequence;
        var rg = { st: st, en: en, sel: [] };
        cmFitLen(item, info, rg);
        var clip = placeItem(seq, info, item, rg, { t: t });
        if (!clip) return "ERR|place";
        var op2 = srcComp(clip, /Opacity/), mo2 = srcComp(clip, /Motion/);
        for (var k = 0; k < keep.length; k++) {
            var c = keep[k][0] === "o" ? op2 : mo2;
            if (c) try { c.properties[keep[k][1]].setValue(keep[k][2], 1); } catch (e2) {}
        }
        return "OK|" + clip.nodeId;
    }
    /* dreamy: the adjustment layer's Track Matte points at the glow track above it */
    function srcMatte(o) {
        var seq = app.project.activeSequence;
        if (!seq) return "ERR|noseq";
        var kd = srcPick(seq);
        if (!kd) return "ERR|nosel";
        var tm = srcComp(kd.clip, /Track Matte/), gb = srcComp(kd.clip, /Gaussian/);
        if (tm) { try { tm.properties[0].setValue(Number(o.t), 1); } catch (e1) {} try { tm.properties[1].setValue(0, 1); } catch (e2) {} }
        if (gb) { try { gb.properties[0].setValue(Number(o.blur) || 40, 1); } catch (e3) {} try { gb.properties[2].setValue(true, 1); } catch (e4) {} }
        return "OK|" + (tm ? 1 : 0) + "|" + (gb ? 1 : 0);
    }

    return { setLang: setLang, legApply: safe(legApply, "legApply"), srcDir: safe(srcDir, "srcDir"), srcPlace: safe(srcPlace, "srcPlace"), srcAdjust: safe(srcAdjust, "srcAdjust"), srcSel: safe(srcSel, "srcSel"), srcSet: safe(srcSet, "srcSet"), srcPut: safe(srcPut, "srcPut"), srcAdj2: safe(srcAdj2, "srcAdj2"), srcSoftDup: safe(srcSoftDup, "srcSoftDup"), srcDel: safe(srcDel, "srcDel"), srcSelect: safe(srcSelect, "srcSelect"), srcFxInit: safe(srcFxInit, "srcFxInit"), srcMatte: safe(srcMatte, "srcMatte"), srcCm: safe(srcCm, "srcCm"),  applyPreset: safe(applyPreset, "applyPreset"), selIds: safe(selIds, "selIds"), fxSel: safe(fxSel, "fxSel"), fxSet: safe(fxSet, "fxSet"), fxLoop: safe(fxLoop, "fxLoop"), fxSpan: safe(fxSpan, "fxSpan"), fxDel: safe(fxDel, "fxDel"), applyCurve: safe(applyCurve, "applyCurve"), restoreCurve: safe(restoreCurve, "restoreCurve"),
        listEffects: safe(listEffects, "listEffects"), addEffect: safe(addEffect, "addEffect"), captureFx: safe(captureFx, "captureFx"), listClipFx: safe(listClipFx, "listClipFx"), addTransition: safe(addTransition, "addTransition"), measureClips: safe(measureClips, "measureClips"), matteLayers: safe(matteLayers, "matteLayers"), grabFrame: safe(grabFrame, "grabFrame"), cleanTmp: safe(cleanTmp, "cleanTmp"), textGet: safe(textGet, "textGet"), textType: safe(textType, "textType"), typerXml: safe(typerXml, "typerXml"), typerProbe: safe(typerProbe, "typerProbe"), typerImport: safe(typerImport, "typerImport"), tmpPath: safe(tmpPath, "tmpPath"), setZoomAt: safe(setZoomAt, "setZoomAt"), resetFx: safe(resetFx, "resetFx"), selCount: safe(selCount, "selCount"), watchSel: safe(watchSel, "watchSel"), diag: safe(diag, "diag"), ping: safe(ping, "ping") };
})();
