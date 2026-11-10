import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, Loader2, Sparkles, Stethoscope, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { authFetch } from "../utils/authFetch";
import { BACKEND_URL } from "../config";
import { useUrlFilters } from "@/hooks/useUrlFilters";

function isValidImage(src) {
  return Boolean(src) && src !== "undefined" && src !== "null";
}

function getInitials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

let doctorsMemoryCache = null;
let doctorsMemoryCacheTime = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function clearDoctorsCache() {
  doctorsMemoryCache = null;
  doctorsMemoryCacheTime = 0;
}

function mapDoctorList(data) {
  const approvedDoctors = data.filter((doc) => doc.approvalStatus === "Approved");
  return approvedDoctors.map((doctor) => {
    const rawSpecs = Array.isArray(doctor.specialization)
      ? doctor.specialization
      : typeof doctor.specialization === "string"
        ? [doctor.specialization]
        : [];
    const specializations = rawSpecs
      .flatMap((s) => (typeof s === "string" ? s.split(",").map((x) => x.trim()) : s))
      .filter(Boolean);
    return {
      ...doctor,
      id: doctor._id,
      _id: doctor._id,
      name: doctor.name || `${doctor.firstName || ""} ${doctor.lastName || ""}`.trim(),
      firstName: doctor.firstName,
      lastName: doctor.lastName,
      education: doctor.education,
      upiId: doctor.upiId,
      price: doctor.price,
      dietPlanFee: doctor.dietPlanFee !== undefined ? doctor.dietPlanFee : 299,
      specializations,
      specialization: specializations.join(", ") || "N/A",
      rawExperience: doctor.experience != null ? Number(doctor.experience) : null,
      experience: doctor.experience ? `${doctor.experience} years` : "0 years",
      email: `${doctor.email}`,
      pricepoint: `${doctor.price || "0"}`,
      priceRange:
        doctor.price < 500 ? "Low" : doctor.price >= 500 && doctor.price <= 1000 ? "Medium" : "High",
      location: doctor.address || doctor.zipCode || null,
      languages: doctor.languages || [],
      language: doctor.languages?.join(", ") || "English",
      rating: typeof doctor.rating === "number" ? doctor.rating : null,
      gender: doctor.gender ? doctor.gender.charAt(0).toUpperCase() + doctor.gender.slice(1) : "N/A",
      profileImage: doctor.profileImage || null,
    };
  });
}

function DoctorAvatar({ src, name }) {
  return (
    <Avatar size="lg">
      {isValidImage(src) && <AvatarImage src={src} alt={name} loading="lazy" decoding="async" />}
      <AvatarFallback className="bg-secondary font-semibold text-primary">
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

const DEFAULT_FILTERS = {
  specialization: "",
  experience: "",
  priceRange: "",
  location: "",
  language: "",
  sort: "",
  rating: "",
  gender: "",
};

// Human-readable chip text per filter key — keys not listed here (e.g. "sort",
// which orders results rather than narrowing them) never render as a chip.
const FILTER_CHIP_LABELS = {
  specialization: (v) => v,
  experience: (v) => ({ "1": "1 year or less", "2-5": "2-5 years experience", "5+": "5+ years experience" }[v] || v),
  priceRange: (v) => ({ Low: "Under ₹500", Medium: "₹500 - ₹1000", High: "Over ₹1000" }[v] || v),
  location: (v) => v,
  language: (v) => v,
  rating: (v) => `${v}★`,
  gender: (v) => v,
};

const EXPERIENCE_OPTIONS = [
  { value: "1", label: "1 year or less" },
  { value: "2-5", label: "2 - 5 years" },
  { value: "5+", label: "More than 5 years" },
];
const PRICE_RANGE_OPTIONS = [
  { value: "Low", label: "Less than ₹500" },
  { value: "Medium", label: "₹500 - ₹1000" },
  { value: "High", label: "More than ₹1000" },
];
const GENDER_OPTIONS = [
  { value: "Male", label: "Male" },
  { value: "Female", label: "Female" },
];
const RATING_OPTIONS = [
  { value: "1", label: "1 star & up" },
  { value: "2", label: "2 star & up" },
  { value: "3", label: "3 star & up" },
  { value: "4", label: "4 star & up" },
  { value: "5", label: "5 star" },
];

// Options derived from the actually-loaded doctor list, so a filter can never
// offer a value that matches zero doctors (or hide one whose value isn't hardcoded).
function deriveOptions(doctors, key) {
  const values = new Set();
  doctors.forEach((d) => {
    if (key === "specialization") {
      d.specializations.forEach((s) => values.add(s));
    } else if (d[key]) {
      values.add(d[key]);
    }
  });
  return [...values].sort().map((v) => ({ value: v, label: v }));
}
const SORT_OPTIONS = [
  { value: "lowToHigh", label: "Rating: Low to High" },
  { value: "highToLow", label: "Rating: High to Low" },
];

function FilterSelect({ id, label, placeholder, options, value, onValueChange, disabled }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={onValueChange} disabled={disabled} items={options}>
        <SelectTrigger id={id}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function DoctorsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const keyword = (searchParams.get("q") || "").trim().toLowerCase();
  const [showFilter, setShowFilter] = useState(
    () => typeof window === "undefined" || window.innerWidth > 860,
  );
  // Filters live in the URL so navigating to /doctor-detail and back restores
  // them instead of resetting — this screen fully unmounts on that navigation.
  const { values: filters, setFilter, setFilters } = useUrlFilters(DEFAULT_FILTERS);
  const [doctors, setDoctors] = useState(() => doctorsMemoryCache || []);
  const [status, setStatus] = useState(() => doctorsMemoryCache ? "ready" : "loading"); // loading | ready | error

  // AI illness-match state.
  const [aiQuery, setAiQuery] = useState("");
  const [aiStatus, setAiStatus] = useState("idle"); // idle | loading | ready | clarify | error
  const [aiError, setAiError] = useState("");
  const [aiRanking, setAiRanking] = useState(null); // Map(id -> { score, reason }) | null
  const [aiQueryUsed, setAiQueryUsed] = useState("");
  const [aiMessage, setAiMessage] = useState("");
  const [aiSuggestions, setAiSuggestions] = useState([]);

  const experienceOptions = useMemo(() => [
    { value: "1", label: t("doctorsScreen.expOptions.one", "1 year or less") },
    { value: "2-5", label: t("doctorsScreen.expOptions.twoToFive", "2 - 5 years") },
    { value: "5+", label: t("doctorsScreen.expOptions.fivePlus", "More than 5 years") },
  ], [t]);

  const priceRangeOptions = useMemo(() => [
    { value: "Low", label: t("doctorsScreen.priceOptions.low", "Less than ₹500") },
    { value: "Medium", label: t("doctorsScreen.priceOptions.medium", "₹500 - ₹1000") },
    { value: "High", label: t("doctorsScreen.priceOptions.high", "More than ₹1000") },
  ], [t]);

  const genderOptions = useMemo(() => [
    { value: "Male", label: t("doctorsScreen.genderOptions.male", "Male") },
    { value: "Female", label: t("doctorsScreen.genderOptions.female", "Female") },
  ], [t]);

  const ratingOptions = useMemo(() => [
    { value: "1", label: t("doctorsScreen.ratingOptions.one", "1 star & up") },
    { value: "2", label: t("doctorsScreen.ratingOptions.two", "2 star & up") },
    { value: "3", label: t("doctorsScreen.ratingOptions.three", "3 star & up") },
    { value: "4", label: t("doctorsScreen.ratingOptions.four", "4 star & up") },
    { value: "5", label: t("doctorsScreen.ratingOptions.five", "5 star") },
  ], [t]);

  const sortOptions = useMemo(() => [
    { value: "lowToHigh", label: t("doctorsScreen.sortOptions.lowToHigh", "Rating: Low to High") },
    { value: "highToLow", label: t("doctorsScreen.sortOptions.highToLow", "Rating: High to Low") },
  ], [t]);

  const filterChipLabels = useMemo(() => ({
    specialization: (v) => v,
    experience: (v) => ({
      "1": t("doctorsScreen.expOptions.one", "1 year or less"),
      "2-5": t("doctorsScreen.expOptions.twoToFive", "2 - 5 years"),
      "5+": t("doctorsScreen.expOptions.fivePlus", "More than 5 years"),
    }[v] || v),
    priceRange: (v) => ({
      Low: t("doctorsScreen.priceOptions.low", "Less than ₹500"),
      Medium: t("doctorsScreen.priceOptions.medium", "₹500 - ₹1000"),
      High: t("doctorsScreen.priceOptions.high", "More than ₹1000"),
    }[v] || v),
    location: (v) => v,
    language: (v) => v,
    rating: (v) => `${v}★`,
    gender: (v) => ({
      Male: t("doctorsScreen.genderOptions.male", "Male"),
      Female: t("doctorsScreen.genderOptions.female", "Female"),
    }[v] || v),
  }), [t]);

  useEffect(() => {
    const isCacheStale = !doctorsMemoryCache || Date.now() - doctorsMemoryCacheTime > CACHE_TTL_MS;
    if (!isCacheStale && doctorsMemoryCache) {
      setDoctors(doctorsMemoryCache);
      setStatus("ready");
      return;
    }

    const token = localStorage.getItem("token");
    authFetch(`${BACKEND_URL}/api/doctors/publicDoctors`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((response) => response.json())
      .then((data) => {
        const mappedDoctors = mapDoctorList(data);
        doctorsMemoryCache = mappedDoctors;
        doctorsMemoryCacheTime = Date.now();
        setDoctors(mappedDoctors);
        setStatus("ready");
      })
      .catch((error) => {
        console.error("Error fetching doctors:", error);
        if (!doctorsMemoryCache) setStatus("error");
      });
  }, []);

  const specializationOptions = useMemo(() => deriveOptions(doctors, "specialization"), [doctors]);
  const locationOptions = useMemo(() => deriveOptions(doctors, "location"), [doctors]);
  const languageOptions = useMemo(() => deriveOptions(doctors, "language"), [doctors]);

  const filteredDoctors = doctors.filter(
    (doctor) =>
      (keyword
        ? doctor.name.toLowerCase().includes(keyword) || doctor.specialization.toLowerCase().includes(keyword)
        : true) &&
      (filters.specialization ? doctor.specializations.includes(filters.specialization) : true) &&
      (filters.experience
        ? (filters.experience === "1" && parseInt(doctor.experience) <= 1) ||
          (filters.experience === "2-5" && parseInt(doctor.experience) >= 2 && parseInt(doctor.experience) <= 5) ||
          (filters.experience === "5+" && parseInt(doctor.experience) > 5)
        : true) &&
      (filters.priceRange ? doctor.priceRange === filters.priceRange : true) &&
      (filters.location ? (doctor.location === filters.location) : true) &&
      (filters.language ? doctor.language.includes(filters.language) : true) &&
      (filters.rating ? (doctor.rating ?? 0) >= parseFloat(filters.rating) : true) &&
      (filters.gender ? doctor.gender === filters.gender : true),
  );

  const aiActive = aiRanking != null;

  // When AI matching is active, keep only ranked doctors and order by AI score
  // instead of the chosen sort; hard filters above still apply, so AI +
  // filters compose.
  const sortedDoctors = useMemo(() => {
    if (aiActive) {
      return filteredDoctors
        .filter((d) => aiRanking.has(d.id))
        .map((d) => ({ ...d, ai: aiRanking.get(d.id) }))
        .sort((a, b) => b.ai.score - a.ai.score);
    }
    return [...filteredDoctors].sort((a, b) => {
      if (filters.sort === "lowToHigh") return (a.rating ?? 0) - (b.rating ?? 0);
      if (filters.sort === "highToLow") return (b.rating ?? 0) - (a.rating ?? 0);
      return 0;
    });
  }, [filteredDoctors, aiActive, aiRanking, filters.sort]);

  // Chips reflect narrowing filters only — "sort" changes order, not results,
  // so it's excluded here and from the count.
  const activeChips = useMemo(
    () =>
      Object.entries(filters)
        .filter(([key, value]) => value !== "" && filterChipLabels[key])
        .map(([key, value]) => ({ key, value, text: filterChipLabels[key](value) })),
    [filters, filterChipLabels],
  );

  const setFilterValue = (key) => (value) => setFilter(key, value);
  const clearFilter = (key) => setFilter(key, "");

  const handleDoctorClick = (doctor) => {
    navigate(`/doctor-detail?id=${doctor.id || doctor._id}`, { state: { doctor } });
  };

  const runAiMatch = useCallback(async () => {
    const query = aiQuery.trim();
    if (!query) return;
    setAiStatus("loading");
    setAiError("");
    try {
      const token = localStorage.getItem("token");
      const res = await authFetch(`${BACKEND_URL}/api/doctors/ai-match`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ query }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "AI matching failed.");

      if (data.status === "clarify") {
        setAiRanking(null);
        setAiQueryUsed("");
        setAiMessage(data.message || "Could you share a bit more about what you're experiencing?");
        setAiSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        setAiStatus("clarify");
        return;
      }

      const map = new Map((data.ranked || []).map((r) => [r.id, { score: r.score, reason: r.reason }]));
      setAiRanking(map);
      setAiQueryUsed(query);
      setAiMessage("");
      setAiSuggestions([]);
      setAiStatus("ready");
    } catch (e) {
      setAiError(e.message || "Something went wrong. Please try again.");
      setAiStatus("error");
    }
  }, [aiQuery]);

  const clearAiMatch = () => {
    setAiRanking(null);
    setAiQueryUsed("");
    setAiMessage("");
    setAiSuggestions([]);
    setAiStatus("idle");
    setAiError("");
  };

  return (
    <div className="relative -mt-8 min-h-screen bg-linear-to-b from-(--jh-cream-tint) to-background pt-8 pb-20">
      <div className="mx-auto mb-10 max-w-2xl px-6 text-center">
        <h1 className="font-display text-3xl leading-tight text-foreground sm:text-4xl">
          {t("doctorsScreen.title", "Find Your Ayurvedic Doctor")}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          {t("doctorsScreen.subtitle", "Describe your concern and let AI find your best-matched practitioners — or browse and filter profiles yourself.")}
        </p>
      </div>

      <div className="mx-auto mb-8 max-w-3xl px-4 sm:px-6 lg:px-8">
        <Card
          className={cn(
            "gap-3 border-primary/20 bg-(--jh-sage-pale) p-5 shadow-(--jh-shadow-rest) transition-colors sm:p-6",
            aiActive && "border-primary/40",
          )}
        >
          <div className="flex flex-col gap-1.5">
            <Badge className="w-fit">
              <Sparkles className="size-3.5" aria-hidden="true" /> {t("doctorsScreen.aiMatch", "AI Match")}
            </Badge>
            <h2 className="font-display text-xl text-foreground">
              {t("doctorsScreen.aiHeading", "Describe your concern, meet your doctor")}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t("doctorsScreen.aiDescription", "Tell us your symptoms or condition in your own words. Our AI ranks the doctors best suited to help.")}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start">
            <Textarea
              className="min-h-16 flex-1 bg-card"
              placeholder={t("doctorsScreen.aiPlaceholder", "e.g. I've had chronic acidity and bloating after meals for a few months…")}
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) runAiMatch();
              }}
              rows={2}
              maxLength={800}
            />
            <Button
              type="button"
              className="sm:w-auto"
              onClick={runAiMatch}
              disabled={aiStatus === "loading" || !aiQuery.trim()}
            >
              {aiStatus === "loading" ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {t("doctorsScreen.analyzing", "Analyzing…")}
                </>
              ) : (
                t("doctorsScreen.findMatch", "Find my match")
              )}
            </Button>
          </div>

          {aiStatus === "error" && <p className="text-sm font-medium text-destructive">{aiError}</p>}

          {aiStatus === "clarify" && (
            <div className="flex flex-col gap-2 rounded-lg border border-primary/20 bg-card p-3.5">
              <p className="text-sm leading-relaxed text-foreground">{aiMessage}</p>
              {aiSuggestions.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {aiSuggestions.map((suggestion, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-sm leading-relaxed text-muted-foreground">
                      <span aria-hidden="true">•</span> {suggestion}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {aiActive && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
              <span className="text-muted-foreground">
                {t("doctorsScreen.showingMatches", "Showing AI matches for:")} <strong className="text-foreground">&ldquo;{aiQueryUsed}&rdquo;</strong>
              </span>
              <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={clearAiMatch}>
                {t("doctorsScreen.clearAiMatch", "Clear AI match")}
              </Button>
            </div>
          )}
        </Card>
      </div>

      <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 sm:px-6 md:flex-row lg:px-8">
        <aside className="w-full flex-none md:sticky md:top-6 md:w-70">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-card px-4.5 py-4 text-left text-base font-semibold text-foreground shadow-(--jh-shadow-rest)"
            aria-expanded={showFilter}
            onClick={() => setShowFilter((v) => !v)}
          >
            <span className="inline-flex items-center gap-2">
              {t("doctorsScreen.filterTitle", "Filter doctors")}
              {activeChips.length > 0 && (
                <Badge className="min-w-5 justify-center">{activeChips.length}</Badge>
              )}
            </span>
            <ChevronDown
              className={cn("size-4 shrink-0 text-primary transition-transform duration-200", showFilter && "rotate-180")}
              aria-hidden="true"
            />
          </button>

          <div
            className={cn(
              "grid transition-[grid-template-rows] duration-300 ease-out",
              showFilter ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <Card className="mt-2.5 gap-4 p-4.5 shadow-(--jh-shadow-rest)">
                <div className="flex items-center justify-between">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {t("doctorsScreen.filterSubtitle", "Narrow the list by specialization, budget, and more.")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto self-start p-0 text-(--jh-bark-brown) disabled:opacity-50"
                  disabled={activeChips.length === 0}
                  onClick={() => setFilters(DEFAULT_FILTERS)}
                >
                  {t("doctorsScreen.clearAll", "Clear all")}
                </Button>

                <FilterSelect
                  id="specialization"
                  label={t("doctorsScreen.specialization", "Specialization")}
                  placeholder={t("doctorsScreen.allSpecializations", "All specializations")}
                  options={specializationOptions}
                  value={filters.specialization}
                  onValueChange={setFilterValue("specialization")}
                />

                <div className="grid grid-cols-2 gap-3.5">
                  <FilterSelect
                    id="experience"
                    label={t("doctorsScreen.experience", "Experience")}
                    placeholder={t("doctorsScreen.any", "Any")}
                    options={experienceOptions}
                    value={filters.experience}
                    onValueChange={setFilterValue("experience")}
                  />
                  <FilterSelect
                    id="priceRange"
                    label={t("doctorsScreen.priceRange", "Price range")}
                    placeholder={t("doctorsScreen.all", "All")}
                    options={priceRangeOptions}
                    value={filters.priceRange}
                    onValueChange={setFilterValue("priceRange")}
                  />
                  <FilterSelect
                    id="location"
                    label={t("doctorsScreen.location", "Location")}
                    placeholder={t("doctorsScreen.allLocations", "All locations")}
                    options={locationOptions}
                    value={filters.location}
                    onValueChange={setFilterValue("location")}
                  />
                  <FilterSelect
                    id="language"
                    label={t("doctorsScreen.language", "Language")}
                    placeholder={t("doctorsScreen.allLanguages", "All languages")}
                    options={languageOptions}
                    value={filters.language}
                    onValueChange={setFilterValue("language")}
                  />
                  <FilterSelect
                    id="gender"
                    label={t("doctorsScreen.gender", "Gender")}
                    placeholder={t("doctorsScreen.any", "Any")}
                    options={genderOptions}
                    value={filters.gender}
                    onValueChange={setFilterValue("gender")}
                  />
                  <FilterSelect
                    id="rating"
                    label={t("doctorsScreen.rating", "Rating")}
                    placeholder={t("doctorsScreen.any", "Any")}
                    options={ratingOptions}
                    value={filters.rating}
                    onValueChange={setFilterValue("rating")}
                  />
                </div>

                <div className="border-t border-border pt-4">
                  <FilterSelect
                    id="sort"
                    label={t("doctorsScreen.sortBy", "Sort by")}
                    placeholder={t("doctorsScreen.defaultSort", "Default")}
                    options={sortOptions}
                    value={filters.sort}
                    onValueChange={setFilterValue("sort")}
                    disabled={aiActive}
                  />
                  {aiActive && (
                    <p className="mt-1.5 text-xs text-muted-foreground">{t("doctorsScreen.aiSortNotice", "Sorting is set by AI match")}</p>
                  )}
                </div>
              </Card>
            </div>
          </div>
        </aside>

        <div className="w-full min-w-0 flex-1">
          <div className="mb-4.5 flex min-h-8 flex-wrap items-center gap-x-4 gap-y-2.5">
            <span className="text-sm font-semibold whitespace-nowrap text-muted-foreground">
              {status === "ready"
                ? t(aiActive ? "doctorsScreen.doctorsMatched" : "doctorsScreen.doctorsFound", { count: sortedDoctors.length })
                : " "}
            </span>

            {(keyword || activeChips.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {keyword && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-(--jh-sage-pale) py-1.5 pr-2.5 pl-3.5 text-sm font-semibold text-(--jh-olive-deep) transition-colors hover:bg-(--jh-sage-pale-2)"
                    onClick={() =>
                      setSearchParams(
                        (prev) => {
                          const next = new URLSearchParams(prev);
                          next.delete("q");
                          return next;
                        },
                        { replace: true },
                      )
                    }
                  >
                    &ldquo;{searchParams.get("q")}&rdquo;
                    <X className="size-3.5" aria-hidden="true" />
                    <span className="sr-only">Clear search</span>
                  </button>
                )}
                {activeChips.map((chip) => (
                  <button
                    type="button"
                    key={chip.key}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-(--jh-sage-pale) py-1.5 pr-2.5 pl-3.5 text-sm font-semibold text-(--jh-olive-deep) transition-colors hover:bg-(--jh-sage-pale-2)"
                    onClick={() => clearFilter(chip.key)}
                  >
                    {chip.text}
                    <X className="size-3.5" aria-hidden="true" />
                    <span className="sr-only">Remove {chip.text} filter</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] items-stretch gap-5">
            {status === "loading" &&
              Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="gap-3 p-6" aria-hidden="true">
                  <Skeleton className="size-13 rounded-full" />
                  <Skeleton className="h-3.5 w-3/5" />
                  <Skeleton className="h-3.5 w-4/5" />
                  <Skeleton className="h-3.5 w-7/10" />
                  <Skeleton className="mt-2 h-10.5 w-full" />
                </Card>
              ))}

            {status === "error" && (
              <EmptyState
                className="col-span-full"
                icon={Stethoscope}
                title={t("doctorsScreen.empty.errorTitle", "Couldn't load doctors")}
                description={t("doctorsScreen.empty.errorDesc", "Please refresh the page and try again.")}
              />
            )}

            {status === "ready" && sortedDoctors.length === 0 && (
              <EmptyState
                className="col-span-full"
                icon={Stethoscope}
                title={aiActive ? t("doctorsScreen.empty.noMatchTitle", "No doctors matched your description") : t("doctorsScreen.empty.noFilterTitle", "No doctors match your filters")}
                description={
                  aiActive
                    ? t("doctorsScreen.empty.noMatchDesc", "Try describing your concern differently, or clear your filters to see more results.")
                    : t("doctorsScreen.empty.noFilterDesc", "Try clearing a filter to see more results.")
                }
                action={
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setFilters(DEFAULT_FILTERS);
                      clearAiMatch();
                    }}
                  >
                    {t("doctorsScreen.empty.clearFilters", "Clear filters")}
                  </Button>
                }
              />
            )}

            {status === "ready" &&
              sortedDoctors.map((doctor) => (
                <Card
                  key={doctor.id}
                  className={cn(
                    "cursor-pointer justify-between gap-3.5 p-6 shadow-(--jh-shadow-card) transition-all duration-300 ease-out hover:-translate-y-1.5 hover:shadow-(--jh-shadow-hover)",
                    doctor.ai && "border-primary/40",
                  )}
                  onClick={() => handleDoctorClick(doctor)}
                >
                  <div className="flex flex-col gap-2">
                    <div className="mb-1.5 flex items-center gap-3">
                      <DoctorAvatar src={doctor.profileImage} name={doctor.name} />
                      <div className="font-display text-lg font-semibold text-foreground">
                        {doctor.name?.startsWith("Dr.") ? doctor.name : `Dr. ${doctor.name}`}
                      </div>
                    </div>

                    {doctor.ai && (
                      <div className="mb-1 flex flex-col gap-1 rounded-lg bg-(--jh-sage-pale) p-2.5">
                        <Badge className="w-fit">
                          <Sparkles className="size-3.5" aria-hidden="true" /> {t("doctorsScreen.aiScoreMatch", { score: doctor.ai.score, defaultValue: `${doctor.ai.score}% match` })}
                        </Badge>
                        <p className="text-sm leading-relaxed text-(--jh-olive-deep)">{doctor.ai.reason}</p>
                      </div>
                    )}

                    <p className="text-sm leading-relaxed text-muted-foreground">
                      <span className="mr-1 font-bold text-foreground">{t("doctorsScreen.card.specialization", "Specialization")}</span>
                      {doctor.specialization}
                    </p>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      <span className="mr-1 font-bold text-foreground">{t("doctorsScreen.card.experience", "Experience")}</span>
                      {doctor.rawExperience != null
                        ? t("doctorsScreen.card.yearsExp", { count: doctor.rawExperience, defaultValue: `${doctor.rawExperience} years` })
                        : (doctor.experience || t("doctorsScreen.card.notSpecified", "Not specified"))}
                    </p>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      <span className="mr-1 font-bold text-foreground">{t("doctorsScreen.card.location", "Location")}</span>
                      {doctor.location || t("doctorsScreen.card.notSpecified", "Not specified")}
                    </p>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      <span className="mr-1 font-bold text-foreground">{t("doctorsScreen.card.languages", "Languages")}</span>
                      {doctor.languages?.length ? doctor.languages.join(", ") : t("doctorsScreen.card.english", "English")}
                    </p>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      <span className="mr-1 font-bold text-foreground">{t("doctorsScreen.card.gender", "Gender")}</span>
                      {doctor.gender === "Male" ? t("doctorsScreen.genderOptions.male", "Male") : doctor.gender === "Female" ? t("doctorsScreen.genderOptions.female", "Female") : doctor.gender}
                    </p>
                  </div>

                  <Button
                    type="button"
                    className="w-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDoctorClick(doctor);
                    }}
                  >
                    {t("doctorsScreen.card.bookConsultation", "Book Consultation")}
                  </Button>
                </Card>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default DoctorsScreen;
