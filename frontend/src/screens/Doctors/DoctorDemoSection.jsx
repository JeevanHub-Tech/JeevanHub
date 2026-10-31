import React, { useState } from "react";
import { Play, Video, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import doctorPoster from "../../media/appoint1.jpg";

/**
 * 💡 DOCTOR DEMO VIDEO CONFIGURATION:
 * When your doctor walkthrough video is ready, paste the URL below (YouTube embed, Vimeo, Cloudinary, or direct MP4).
 * Once added, opening the demo video screen will play it right here.
 */
const DOCTOR_DEMO_VIDEO_URL = "";

export default function DoctorDemoSection() {
  const { t } = useTranslation();
  const [isVisible, setIsVisible] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const isEmbed =
    DOCTOR_DEMO_VIDEO_URL &&
    (DOCTOR_DEMO_VIDEO_URL.includes("youtube.com") ||
      DOCTOR_DEMO_VIDEO_URL.includes("youtu.be") ||
      DOCTOR_DEMO_VIDEO_URL.includes("vimeo.com"));

  const handleOpenVideoScreen = () => {
    setIsVisible(true);
    if (DOCTOR_DEMO_VIDEO_URL) {
      setIsPlaying(true);
    }
  };

  const handleCloseVideoScreen = () => {
    setIsVisible(false);
    setIsPlaying(false);
  };

  // 1. Initial State: Only the button centered on the dashboard
  if (!isVisible) {
    return (
      <div className="mt-14 mb-8 flex flex-col items-center justify-center text-center">
        <Button
          size="lg"
          onClick={handleOpenVideoScreen}
          className="h-12 rounded-full px-7 text-base font-semibold shadow-md gap-2.5 transition-all hover:scale-105 hover:shadow-lg"
        >
          <Play className="size-4 fill-current" />
          {t("doctorHome.watchDemoVideo", "Watch Doctor Demo Video")}
        </Button>
      </div>
    );
  }

  // 2. Active State: Demo video screen appears with 16:9 player and close button
  return (
    <div className="mt-10 mb-8 mx-auto max-w-4xl rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-md transition-all duration-300">
      {/* Top Bar with Title and Close Button */}
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-xs font-semibold">
            <Video className="mr-1 size-3" />
            {t("doctorHome.demoVideo.doctorGuide", "Doctor Walkthrough")}
          </Badge>
          <h3 className="font-display text-base font-bold text-foreground sm:text-lg">
            {t("doctorHome.demoVideo.title", "Doctor Portal Walkthrough")}
          </h3>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={handleCloseVideoScreen}
          className="h-8 gap-1 rounded-md px-2.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
          {t("common.closeVideo", "Close Video")}
        </Button>
      </div>

      {/* 16:9 Video Screen */}
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-slate-950 shadow-inner">
        {isPlaying && DOCTOR_DEMO_VIDEO_URL ? (
          isEmbed ? (
            <iframe
              src={`${DOCTOR_DEMO_VIDEO_URL}${
                DOCTOR_DEMO_VIDEO_URL.includes("?") ? "&" : "?"
              }autoplay=1`}
              title="Doctor Portal Walkthrough Video"
              className="size-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <video
              src={DOCTOR_DEMO_VIDEO_URL}
              controls
              autoPlay
              className="size-full object-cover"
            >
              Your browser does not support the video tag.
            </video>
          )
        ) : (
          <div
            onClick={() => {
              if (DOCTOR_DEMO_VIDEO_URL) setIsPlaying(true);
            }}
            className={`group relative size-full ${
              DOCTOR_DEMO_VIDEO_URL ? "cursor-pointer" : "cursor-default"
            }`}
          >
            {/* Poster Preview Image */}
            <img
              src={doctorPoster}
              alt="Doctor Portal Walkthrough Preview"
              className="size-full object-cover opacity-85 transition-transform duration-700 ease-out group-hover:scale-105"
            />

            {/* Dark Gradient Overlay */}
            <div className="absolute inset-0 bg-linear-to-t from-slate-950/85 via-slate-950/35 to-slate-950/25" />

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
          </div>
        )}
      </div>
    </div>
  );
}
