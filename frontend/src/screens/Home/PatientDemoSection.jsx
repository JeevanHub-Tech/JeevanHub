import React, { useState } from "react";
import { Play, Video, ShieldCheck, FileHeart, PackageCheck } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import videoPoster from "../../media/appoint3.jpg";

/**
 * 💡 DEMO VIDEO CONFIGURATION:
 * When your demo video is ready, paste the URL below (YouTube embed, Vimeo, Cloudinary, or /media/v1.mp4).
 * Once added, clicking the video will immediately play it right here.
 */
const PATIENT_DEMO_VIDEO_URL = "";

export default function PatientDemoSection() {
  const { t } = useTranslation();
  const [isPlaying, setIsPlaying] = useState(false);

  const isEmbed =
    PATIENT_DEMO_VIDEO_URL &&
    (PATIENT_DEMO_VIDEO_URL.includes("youtube.com") ||
      PATIENT_DEMO_VIDEO_URL.includes("youtu.be") ||
      PATIENT_DEMO_VIDEO_URL.includes("vimeo.com"));

  const handlePlayClick = () => {
    // If no video URL is configured yet, do not trigger anything
    if (!PATIENT_DEMO_VIDEO_URL) return;
    setIsPlaying(true);
  };

  const steps = [
    {
      icon: ShieldCheck,
      title: t("homeScreen.demoVideo.step1Title", "1. Book Verified Doctor"),
      desc: t(
        "homeScreen.demoVideo.step1Desc",
        "Choose certified BAMS & MD Ayurvedic practitioners by specialty, language, and verified ratings."
      ),
    },
    {
      icon: FileHeart,
      title: t("homeScreen.demoVideo.step2Title", "2. Video Consult & Diet Plan"),
      desc: t(
        "homeScreen.demoVideo.step2Desc",
        "Conduct a 1-on-1 confidential video consultation and receive your personalized diet and wellness plan."
      ),
    },
    {
      icon: PackageCheck,
      title: t("homeScreen.demoVideo.step3Title", "3. Pure Medicine Delivery"),
      desc: t(
        "homeScreen.demoVideo.step3Desc",
        "Get authentic, lab-tested herbal formulations and medicines delivered straight to your doorstep."
      ),
    },
  ];

  return (
    <section
      id="patient-demo-section"
      className="relative scroll-mt-20 border-y border-border/60 bg-muted/20 py-16 sm:py-24"
      aria-label="Patient Demo Video"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
            <Video className="size-3.5" />
            {t("homeScreen.demoVideo.badge", "How JeevanHub Works")}
          </div>
          <h2 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
            {t("homeScreen.demoVideo.title", "See How Easy It Is to Receive Personalized Care")}
          </h2>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">
            {t(
              "homeScreen.demoVideo.subtitle",
              "Watch our quick walkthrough to see how effortless it is to consult certified Ayurvedic doctors, receive custom diet plans, and order authentic remedies."
            )}
          </p>
        </div>

        {/* Video Player / Frame Container */}
        <div className="mt-12 mx-auto max-w-4xl">
          <div
            onClick={handlePlayClick}
            className={`group relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-slate-950 shadow-2xl transition-all duration-300 ${
              PATIENT_DEMO_VIDEO_URL
                ? "cursor-pointer hover:border-primary/50 hover:shadow-primary/10"
                : "cursor-default"
            }`}
            role={PATIENT_DEMO_VIDEO_URL ? "button" : undefined}
            tabIndex={PATIENT_DEMO_VIDEO_URL ? 0 : undefined}
            onKeyDown={(e) => {
              if (PATIENT_DEMO_VIDEO_URL && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                handlePlayClick();
              }
            }}
            aria-label="Patient Demo Video"
          >
            {isPlaying && PATIENT_DEMO_VIDEO_URL ? (
              isEmbed ? (
                <iframe
                  src={`${PATIENT_DEMO_VIDEO_URL}${
                    PATIENT_DEMO_VIDEO_URL.includes("?") ? "&" : "?"
                  }autoplay=1`}
                  title="Patient Demo Video"
                  className="size-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  src={PATIENT_DEMO_VIDEO_URL}
                  controls
                  autoPlay
                  className="size-full object-cover"
                >
                  Your browser does not support the video tag.
                </video>
              )
            ) : (
              <>
                {/* Poster Background */}
                <img
                  src={videoPoster}
                  alt="JeevanHub Patient Consultation Demo Preview"
                  className="size-full object-cover opacity-80 transition-transform duration-700 ease-out group-hover:scale-105"
                />

                {/* Dark Gradient Overlay */}
                <div className="absolute inset-0 bg-linear-to-t from-slate-950/85 via-slate-950/35 to-slate-950/25" />

                {/* Top Badge */}
                <div className="absolute top-4 left-4 pointer-events-none">
                  <Badge
                    variant="secondary"
                    className="bg-background/85 text-foreground backdrop-blur-md shadow-xs text-xs font-semibold px-3 py-1"
                  >
                    {t("homeScreen.demoVideo.patientGuide", "Patient Walkthrough")}
                  </Badge>
                </div>

                {/* Central Play Button */}
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                  <div className="relative flex items-center justify-center">
                    <span className="absolute size-20 sm:size-24 rounded-full bg-primary/40 animate-ping opacity-60" />
                    <span className="absolute size-24 sm:size-28 rounded-full bg-primary/20 blur-md" />

                    <div className="relative flex size-16 sm:size-20 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-2xl transition-all duration-300 group-hover:scale-110 group-hover:bg-primary/95 group-active:scale-95">
                      <Play className="ml-1 size-7 sm:size-8 fill-current text-white" />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* 3 Step Highlights Below Video */}
        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-3 max-w-5xl mx-auto">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <div
                key={index}
                className="group relative flex flex-col gap-3 rounded-2xl border border-border bg-card p-6 shadow-xs transition-all duration-300 hover:border-primary/40 hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="size-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-foreground">{step.title}</h3>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">{step.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
