#!/usr/bin/env python3
"""Checks a copy_overrides JSON (or a request JSON that contains copy_overrides).
usage: python3 check_copy_overrides.py copy-overrides.json [request.json] [--entry entry.json]
A year or number (for example "Since 2011" or "15 years") is allowed when the SAME value is in the request's own facts: year_started,
years_in_business, business_description, tagline, content_inputs.* (and the raw entry file if --entry is given). Years in business can also be
worked out from year_started. Anything else with digits still fails.
A claim word such as 'licensed' or 'insured' is allowed only when the same word is in business_description, tagline or content_inputs.
Exit code 1 on any FAIL. Limits are in LIMITS below and in COPY-OVERRIDES-GUIDE.md."""
import json, re, sys
OPTIONAL=("testimonial_quote","testimonial_name","extra_pages","faq","trust1_title","trust1_text","trust2_title","trust2_text","trust3_title","trust3_text","stats","seo","seo_trade","seo_trade_services",
          # bold Home (Nov 23 2026): Content Writer keys read by build_site.add_bold_tokens / build_context
          "stats_note","office_hours_label","office_hours_text","features_intro","contact_label_phone","contact_label_email","contact_label_hours",
          "hero_headline_accent","doctor_tile1_text","doctor_tile2_text","doctor_tile3_title","doctor_tile3_text","doctor_tile4_text")   # allowed in addition to the 9 keys; see COPY-OVERRIDES-GUIDE.md (trust cards are checked below)
KEYS=["hero_headline","hero_sub","services_intro","about_heading","about_text","cta_heading","cta_text","contact_intro","service_desc"]
LIMITS={"hero_headline":(3,8,1),"hero_sub":(10,20,2),"services_intro":(8,20,1),"about_heading":(2,6,1),"about_text":(20,45,3),
        "cta_heading":(2,6,1),"cta_text":(8,20,2),"contact_intro":(8,20,2)}   # (min words, max words, max sentences)
SVC=(12,18,2)   # min, max words, max spread between descriptions
BAN={"dash":r"[\u2014\u2013]|\s-\s|--","small business":r"(?i)small[- ]business","Kelly/Ed":r"(?i)kelly website design|\bEdward\b|\bEd\b|\bI\b|\bI'm\b|\bI've\b",
 "phone/call":r"(?i)\bcall(s|ing)?\b|\bphone\b|\btelephone\b|\btext us\b","in-person/address":r"(?i)in[- ]person|face[- ]to[- ]face|\bmeet(ing)?s?\b|\bvisit(s|ing)?\b|on-site|our office|stop by|\baddress\b|\bsuite\b|\bzip\b|\bstreet\b|walk[- ]in",
 "invented claims":r"(?i)\bguarantee[sd]?\b|\blicensed?\b|\binsured\b|\bbonded\b|\bcertified\b|award|\bbest\b|#1|top[- ]rated|five[- ]star|\breviews?\b|\byears?\b|since \d|family[- ]owned|locally owned|\bfree\b|\bfastest\b|\bunlimited\b|\bsame[- ]day\b|\bcheap|\baffordable\b|\bexperts?\b|\bexperienced\b",
 "service area beyond request":r"(?i)\bnearby\b|\bsurrounding\b|\bcounty\b|\bregion\b|\bmetro\b|\bbucks\b|\bphiladelphia\b|\bareas?\b","digits":r"\d"}
def facts_numbers(req,entry_path=None):
    """Numbers the client actually gave us (strings of digits), plus years-in-business worked out from year_started."""
    bits=[]
    if req:
        for k in ("year_started","years_in_business","business_description","tagline"): bits.append(str(req.get(k,"")))
        bits+= [str(v) for v in (req.get("content_inputs") or {}).values()]
    if entry_path:
        try: bits.append(json.dumps(json.load(open(entry_path)),ensure_ascii=False))
        except Exception: bits.append(open(entry_path,errors="ignore").read())
    nums={n.replace(",","") for b in bits for n in re.findall(r"\d[\d,]*",b)}
    ys=str((req or {}).get("year_started","")).strip()
    if ys.isdigit():
        ref=str((req or {}).get("requested_at",""))[:4]; yr=int(ref) if ref.isdigit() else 2026
        nums.add(str(max(yr-int(ys),0)))
    return nums
def facts_words(req,entry_path=None):
    bits=[]
    if req:
        for k in ("business_description","tagline"): bits.append(str(req.get(k,"")))
        bits+= [str(v) for v in (req.get("content_inputs") or {}).values()]
    if entry_path: bits.append(open(entry_path,errors="ignore").read())
    return " ".join(bits).lower()
def strip_given(t,nums):
    """Remove 'since YYYY', 'N years' and bare numbers that the client gave us, so the claim rules do not flag them."""
    t=re.sub(r"(?i)since\s+(\d[\d,]*)",lambda m:"" if m.group(1).replace(",","") in nums else m.group(0),t)
    t=re.sub(r"(?i)(\d[\d,]*)\+?\s+years?",lambda m:"" if m.group(1).replace(",","") in nums else m.group(0),t)
    t=re.sub(r"\d[\d,]*",lambda m:"" if m.group(0).replace(",","") in nums else m.group(0),t)
    return t
wc=lambda s:len(s.split())
sent=lambda s:len(re.findall(r"[.!?](?:\s|$)",s.strip()))
def main():
    args=[a for a in sys.argv[1:]]; entry_path=None
    if "--entry" in args: i=args.index("--entry"); entry_path=args[i+1]; del args[i:i+2]
    p=args[0]; fails=[]; 
    try: raw=json.load(open(p))
    except Exception as e: print("FAIL invalid JSON:",e); return 1
    ov=raw.get("copy_overrides",raw)
    req=json.load(open(args[1])) if len(args)>1 else (raw if "business_name" in raw else None)
    nums=facts_numbers(req,entry_path); facts_text=facts_words(req,entry_path)
    if set(ov)-set(OPTIONAL)!=set(KEYS): fails.append(f"keys differ: missing {sorted(set(KEYS)-set(ov))} extra {sorted(set(ov)-set(KEYS)-set(OPTIONAL))}")
    strs=[]
    for k in KEYS[:-1]:
        v=ov.get(k)
        if not isinstance(v,str) or not v.strip(): fails.append(f"{k}: empty or not a string"); continue
        lo,hi,ms=LIMITS[k]; n=wc(v); s=sent(v); strs.append((k,v))
        ok=lo<=n<=hi and s<=ms; print(f"  {'OK  ' if ok else 'FAIL'} {k}: {n} words, {s} sentence(s)  (limit {lo}-{hi} words, {ms} sentences)")
        if not ok: fails.append(f"{k} length")
    sd=ov.get("service_desc",{})
    if not isinstance(sd,dict) or not sd: fails.append("service_desc must be an object name -> text")
    else:
        if req:
            names=[re.sub(r"^\s*[-*\u2022\d.)]+\s*","",x).strip() for x in re.split(r"[\n;,]+",str(req.get("services_to_list","")))]; names=[n for n in names if n]
            if set(names)!=set(sd): fails.append(f"service_desc keys must equal the request services exactly. missing {sorted(set(names)-set(sd))} extra {sorted(set(sd)-set(names))}")
        counts=[wc(v) for v in sd.values()]
        for k,v in sd.items(): strs.append(("service_desc: "+k,v)); n=wc(v); ok=SVC[0]<=n<=SVC[1]; print(f"  {'OK  ' if ok else 'FAIL'} service_desc '{k}': {n} words"); 
        for v in counts:
            if not SVC[0]<=v<=SVC[1]: fails.append("service_desc length")
        spread=max(counts)-min(counts); print(f"  {'OK  ' if spread<=SVC[2] else 'FAIL'} service_desc spread {spread} (max {SVC[2]})")
        if spread>SVC[2]: fails.append("service_desc spread")
    # optional trust cards (trust1_title... trust3_text): all-or-nothing per card, short, and the same wording rules as the page copy
    given=[n for n in (1,2,3) if ov.get(f"trust{n}_title") or ov.get(f"trust{n}_text")]
    for n in given:
        t,x=str(ov.get(f"trust{n}_title","")).strip(),str(ov.get(f"trust{n}_text","")).strip()
        if not t or not x: fails.append(f"trust{n}: give both trust{n}_title and trust{n}_text (or neither, then the template card is used)"); continue
        okt=1<=wc(t)<=5; okx=5<=wc(x)<=16 and sent(x)<=2
        print(f"  {'OK  ' if okt and okx else 'FAIL'} trust{n}: title {wc(t)} words (1-5), text {wc(x)} words, {sent(x)} sentence(s) (5-16 words, 2 max)")
        if not (okt and okx): fails.append(f"trust{n} length")
        strs.append((f"trust{n}_title",t)); strs.append((f"trust{n}_text",x))
    if given and len(given)<3: print(f"  note: only trust card(s) {given} are written; the others fall back to the template wording (mixing is fine, but all 3 is better)")
    if ov.get("testimonial_quote") and not str(ov.get("testimonial_name","")).strip(): print("  note: testimonial_quote without testimonial_name (the name line is left out)")
    if ov.get("testimonial_name") and not ov.get("testimonial_quote"): fails.append("testimonial_name without testimonial_quote (nothing is shown)")
    # the testimonial is the client's own words: only the numbers and claim rules do not apply to it; page copy rules do.
    EP=ov.get("extra_pages") or {}
    if not isinstance(EP,dict): fails.append("extra_pages must be an object page name -> {heading, intro, body, faq}"); EP={}
    for nm,o in EP.items():
        if not isinstance(o,dict): fails.append(f"extra_pages '{nm}' must be an object"); continue
        for k in ("heading","intro","body"):
            if o.get(k): strs.append((f"extra_pages '{nm}'.{k}",str(o[k])))
        fl=o.get("faq") or []
        if len(fl)>8: fails.append(f"extra_pages '{nm}': faq has {len(fl)} items (max 8)")
        for j,x in enumerate(fl,1):
            if not (isinstance(x,dict) and str(x.get("q","")).strip() and str(x.get("a","")).strip()): fails.append(f"extra_pages '{nm}': faq item {j} needs q and a"); continue
            strs.append((f"extra_pages '{nm}' faq {j} q",x["q"])); strs.append((f"extra_pages '{nm}' faq {j} a",x["a"]))
    # bold Home keys: short labels and intro lines get the same wording rules
    for k in ("features_intro","stats_note","office_hours_label","office_hours_text","contact_label_phone","contact_label_email","contact_label_hours"):
        if str(ov.get(k) or "").strip(): strs.append((k,str(ov[k]).strip()))
    if isinstance(ov.get("stats"),list):
        for j,x in enumerate(ov["stats"],1):
            if isinstance(x,dict): strs.append((f"stats {j} value",str(x.get("value",""))));strs.append((f"stats {j} label",str(x.get("label",""))))
    # top-level copy_overrides.faq (Home FAQ block when there is no FAQ page, Nov 23 2026): same wording rules
    if isinstance(ov.get("faq"),list):
        if len(ov["faq"])>8: fails.append(f"faq has {len(ov['faq'])} items (max 8)")
        for j,x in enumerate(ov["faq"],1):
            if not (isinstance(x,dict) and str(x.get("q","")).strip() and str(x.get("a","")).strip()): fails.append(f"faq item {j} needs q and a"); continue
            strs.append((f"faq {j} q",str(x["q"]))); strs.append((f"faq {j} a",str(x["a"])))
    WORD_OK={"cta_heading":{"visit"}}   # Edward Nov 23 2026: 'Visit Our Location' is his primary CTA; only the word 'visit' is allowed there (other in-person words still fail)
    LABEL_OK={"contact_label_phone":{"phone/call"},"contact_label_email":{"phone/call"},"office_hours_label":{"phone/call"}}   # 'Call Us' is fine as a contact LABEL (Edward-approved UI wording)
    SAMPLE_DIGITS=("stats ","office_hours_text")   # sample figures/hours the Content Writer marks as sample (stats_note / 'Sample hours') may use digits
    for label,t in strs:
        t2=strip_given(re.sub(r"(?i)\bcall 911\b","",t),nums)   # "call 911": emergency instruction (doctor/medical sites must say it), not a phone-us promise
        if label.startswith(SAMPLE_DIGITS) and ("sample" in str(ov.get("stats_note","")).lower() or "sample" in t.lower()): t2=re.sub(r"\d","",t2)
        if req:   # the client's own town is allowed (the hard-coded area ban lists 'philadelphia')
            _tw=str(req.get('town_or_area','')).split(',')[0].strip()
            if _tw: t2=re.sub(r'(?i)\b'+re.escape(_tw)+r'\b','',t2)
        for b,pat in BAN.items():
            if b in LABEL_OK.get(label,()): continue
            m=None
            for mm in re.finditer(pat,t2):
                # a claim word (licensed, insured, years...) is fine when the client's own facts use that same word
                if b=="invented claims" and mm.group(0).lower().strip() in facts_text: continue
                if mm.group(0).lower().strip() in WORD_OK.get(label,()): continue
                m=mm; break
            if m: fails.append(f"{label}: banned/unsupported '{m.group(0)}' ({b})")
    if req:
        town=str(req.get("town_or_area","")).split(",")[0].strip(); blob=" ".join(v for _,v in strs)
        if town and town not in blob: fails.append(f"town '{town}' never used")
    print("FAILS:",len(fails)); [print("  -",f) for f in fails]; return 1 if fails else 0
sys.exit(main())
