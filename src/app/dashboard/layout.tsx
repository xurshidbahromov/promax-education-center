"use client";

import { useEffect, useState, useRef } from "react";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import {
  LayoutDashboard,
  LibraryBig,
  FileCheck,
  TrendingUp,
  Gamepad2,
  CircleUserRound,
  ShoppingBag,
  LogOut,
  Menu,
  X,
  Trophy,
  BellRing,
  Loader2,
  Flame
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import NotificationBell from "@/components/NotificationBell";
import DashboardReveal from "@/components/ui/DashboardReveal";
import StreakPill from "@/components/dashboard/StreakPill";
import SoundToggle from "@/components/ui/SoundToggle";
import NavSnowCap from "@/components/ui/NavSnowCap";
import LogoSantaHat from "@/components/ui/LogoSantaHat";
import PhoneVerifyModal from "@/components/dashboard/PhoneVerifyModal";
import { checkAndUpdateDailyStreak } from "@/lib/streak";
import { soundFx } from "@/lib/sound-effects";
import toast from "react-hot-toast";

import { motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import SidebarBetaWidget from "@/components/ui/SidebarBetaWidget";
import { Background } from "@/components/Background";
import {
  fetchShopItemsCached,
  fetchPublishedTestsCached,
  fetchSubjectsCached,
  fetchStudentResultsCached,
} from "@/hooks/useDashboardData";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const { t } = useLanguage();

  // Global event-driven cache invalidation for coins and profile updates
  useEffect(() => {
    const handleSync = () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      queryClient.invalidateQueries({ queryKey: ['fullUserProfile'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    };
    window.addEventListener("promax_coins_updated", handleSync);
    window.addEventListener("promax_profile_updated", handleSync);
    return () => {
      window.removeEventListener("promax_coins_updated", handleSync);
      window.removeEventListener("promax_profile_updated", handleSync);
    };
  }, [queryClient]);

  useEffect(() => {
    const checkUser = async () => {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();

        if (error || !user) {
          router.push("/login");
          return;
        }

        // Fetch profile once (including phone for PhoneVerifyModal) and seed React Query cache
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('full_name, coins, role, avatar_url, phone')
          .eq('id', user.id)
          .single();

        if (profileError || !profile) {
          console.error('Profile error:', profileError);
          await supabase.auth.signOut();
          router.push("/login");
          return;
        }

        // Students, teachers, and staff can all access the dashboard
        // Only redirect to admin if they are ONLY admin (not student/teacher using dashboard)
        if (profile.role === 'admin') {
          router.push("/admin");
          return;
        }

        // Seed React Query cache so child pages render immediately with 0 extra requests
        queryClient.setQueryData(['currentUser'], user);
        queryClient.setQueryData(['userProfile', user.id], profile);
        setCurrentUserId(user.id);

        setLoading(false);

        // Background idle prefetch for core dashboard tabs (Shop, Tests, Lessons, Results) -> 0ms tab switches
        const warmTabs = () => {
          queryClient.prefetchQuery({
            queryKey: ['shopItems'],
            queryFn: fetchShopItemsCached,
            staleTime: 3 * 60 * 1000,
          });
          queryClient.prefetchQuery({
            queryKey: ['publishedTestsAll'],
            queryFn: fetchPublishedTestsCached,
            staleTime: 3 * 60 * 1000,
          });
          queryClient.prefetchQuery({
            queryKey: ['studentSubjects'],
            queryFn: fetchSubjectsCached,
            staleTime: 5 * 60 * 1000,
          });
          queryClient.prefetchQuery({
            queryKey: ['studentResults', user.id],
            queryFn: () => fetchStudentResultsCached(user.id),
            staleTime: 2 * 60 * 1000,
          });
        };

        if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
          (window as any).requestIdleCallback(warmTabs, { timeout: 1200 });
        } else {
          setTimeout(warmTabs, 350);
        }

        // Check and update daily streak
        checkAndUpdateDailyStreak(user.id).then((res) => {
          if (res.newlyAwarded) {
            window.dispatchEvent(new CustomEvent("promax_streak_updated"));
            window.dispatchEvent(new CustomEvent("promax_coins_updated"));
            soundFx.playCoin();
            toast.custom(
              (tObj) => (
                <div
                  className={`${
                    tObj.visible ? "opacity-100 translate-y-0 scale-100" : "opacity-0 -translate-y-2 scale-95"
                  } mt-12 lg:mt-0 pointer-events-auto flex items-center gap-3 w-full max-w-[325px] sm:max-w-sm bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-slate-200/80 dark:border-slate-800 shadow-[0_10px_30px_rgba(15,23,42,0.08)] rounded-2xl px-3.5 py-2.5 transition-all duration-300`}
                >
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <Flame size={17} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-bold font-fredoka text-slate-900 dark:text-white leading-tight truncate">
                      Kunlik faollik • {res.streak.currentStreak}-kun
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      Hisobingizga +{res.rewardCoins} tanga qo&apos;shildi
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-bold tabular-nums shrink-0">
                    +{res.rewardCoins}
                  </span>
                  <button
                    type="button"
                    onClick={() => toast.dismiss(tObj.id)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
                    aria-label="Yopish"
                  >
                    <X size={14} />
                  </button>
                </div>
              ),
              { duration: 4500 }
            );
          }
        });
      } catch (err) {
        console.error('Auth check error:', err);
        router.push("/login");
      }
    };

    checkUser();
  }, [router, supabase, queryClient]);

  // Global tactile click & navigation micro-sounds
  useEffect(() => {
    const handleInteractiveClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest(
        'button, a[href], [role="button"], input[type="checkbox"], input[type="radio"]'
      ) as HTMLElement | null;
      if (!interactive) return;
      if (interactive.dataset.noSound === "true" || interactive.closest('[data-no-sound="true"]')) return;
      if ((interactive as HTMLButtonElement).disabled || interactive.getAttribute("aria-disabled") === "true") return;

      if (interactive.tagName === "A") {
        soundFx.playNavigate();
      } else {
        soundFx.playTap();
      }
    };

    document.addEventListener("click", handleInteractiveClick, true);
    return () => document.removeEventListener("click", handleInteractiveClick, true);
  }, []);

 const handleLogout = async () => {
 await supabase.auth.signOut();
 router.push("/login");
 };

 const menuItems = [
    { name: t('sidebar.dashboard'), href: '/dashboard', icon: LayoutDashboard },
    { name: t('sidebar.lessons') || 'Darslar', href: '/dashboard/lessons', icon: LibraryBig },
    { name: t('sidebar.onlinetests'), href: '/dashboard/tests', icon: FileCheck },
    { name: t('sidebar.results'), href: '/dashboard/results', icon: TrendingUp },
    { name: t('sidebar.games'), href: '/dashboard/games', icon: Gamepad2, beta: true },
    { name: t('sidebar.shop') || 'Do\'kon', href: '/dashboard/shop', icon: ShoppingBag },
    { name: t('sidebar.profile'), href: '/dashboard/profile', icon: CircleUserRound },
 ];

 const mobileMenuItems = [
    { name: t('sidebar.dashboard') || 'Asosiy', shortName: 'Asosiy', href: '/dashboard', icon: LayoutDashboard, matchPrefixes: ['/dashboard'] },
    { name: t('sidebar.lessons') || 'Darslar', shortName: 'Darslar', href: '/dashboard/lessons', icon: LibraryBig, matchPrefixes: ['/dashboard/lessons', '/dashboard/subjects'] },
    { name: t('sidebar.onlinetests') || 'Testlar', shortName: 'Testlar', href: '/dashboard/tests', icon: FileCheck, matchPrefixes: ['/dashboard/tests', '/dashboard/olympiads', '/dashboard/international'] },
    { name: t('sidebar.shop') || "Do'kon", shortName: "Do'kon", href: '/dashboard/shop', icon: ShoppingBag, matchPrefixes: ['/dashboard/shop'] },
    { name: t('sidebar.profile') || 'Profil', shortName: 'Profil', href: '/dashboard/profile', icon: CircleUserRound, matchPrefixes: ['/dashboard/profile'] },
 ];

  const prefetchTabRoute = (href: string) => {
    if (href === '/dashboard/shop') {
      queryClient.prefetchQuery({
        queryKey: ['shopItems'],
        queryFn: fetchShopItemsCached,
        staleTime: 3 * 60 * 1000,
      });
    } else if (href === '/dashboard/tests') {
      queryClient.prefetchQuery({
        queryKey: ['publishedTestsAll'],
        queryFn: fetchPublishedTestsCached,
        staleTime: 3 * 60 * 1000,
      });
    } else if (href === '/dashboard/lessons') {
      queryClient.prefetchQuery({
        queryKey: ['studentSubjects'],
        queryFn: fetchSubjectsCached,
        staleTime: 5 * 60 * 1000,
      });
    } else if (href === '/dashboard/results' && currentUserId) {
      queryClient.prefetchQuery({
        queryKey: ['studentResults', currentUserId],
        queryFn: () => fetchStudentResultsCached(currentUserId),
        staleTime: 2 * 60 * 1000,
      });
    }
  };

  const isTakeTestPage = pathname.includes('/take');

  return (
    <>
      {/* Seamless Reveal & Loading Animation */}
      <DashboardReveal isLoading={loading} />
      {!loading && <PhoneVerifyModal />}

      {!loading && (
        <div className="min-h-screen bg-transparent flex relative overflow-hidden">
          {/* Landing Page Background */}
          <Background />

          {/* Full-Width Seamless Progressive Top Edge Blur (zero vertical seam between sidebar & content) */}
          {!isTakeTestPage && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed top-0 left-0 right-0 h-20 z-30 backdrop-blur-md bg-gradient-to-b from-white/55 via-white/20 to-transparent dark:from-slate-950/65 dark:via-slate-950/25 dark:to-transparent"
              style={{
                height: "calc(5rem + var(--tg-top-offset, 0px))",
                maskImage: "linear-gradient(to bottom, black 45%, transparent 100%)",
                WebkitMaskImage: "linear-gradient(to bottom, black 45%, transparent 100%)",
              }}
            />
          )}

 {/* Desktop Sidebar */}
 {!isTakeTestPage && (
 <aside
 className="hidden lg:flex flex-col sticky top-4 h-[calc(100vh-2rem)] z-40 w-64 ml-4 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border border-white/80 dark:border-slate-800/80 rounded-[1.75rem] shadow-[0_10px_28px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]"
 >
 <div className="h-full flex flex-col">
 {/* Logo */}
 <div className="h-20 flex items-center px-6 border-b border-slate-200/60 dark:border-slate-800/60">
 <Link href="/" className="flex items-center gap-3">
 <div className="relative w-10 h-10 flex-shrink-0">
 <LogoSantaHat size="md" />
 <Image
 src="/favicon.ico"
 alt="Promax Logo"
 fill
 className="object-contain"
 />
 </div>
 <div className="flex flex-col">
 <span className="text-[21px] font-black text-slate-900 dark:text-white font-brand uppercase tracking-[0.12em] leading-none">
 Promax
 </span>
 <span className="text-[8.5px] font-semibold text-brand-orange tracking-[0.34em] uppercase leading-none mt-1.5 pl-[1px] font-sans">
 Education
 </span>
 </div>
 </Link>
 </div>

 {/* Navigation */}
 <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
 {menuItems.map((item) => {
 const isActive =
 item.href === "/dashboard"
 ? pathname === "/dashboard"
 : pathname === item.href || pathname.startsWith(`${item.href}/`) || (item.href === "/dashboard/lessons" && pathname.startsWith("/dashboard/subjects"));
 return (
 <Link
 key={item.href}
 href={item.href}
 onMouseEnter={() => prefetchTabRoute(item.href)}
 onTouchStart={() => prefetchTabRoute(item.href)}
 className={`
 flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-200 group relative overflow-visible
 ${isActive
 ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm font-semibold"
 : "text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white font-medium"
 }
 `}
 >
 {isActive && <NavSnowCap key={`snow-${item.href}`} variant="sidebar-item" />}
 <item.icon size={19} strokeWidth={isActive ? 2.2 : 1.9} className={isActive ? "" : "group-active:scale-95 transition-transform"} />
 <span className="text-[14px]">{item.name}</span>
 </Link>
 );
 })}
 </nav>

 {/* User Profile & Logout */}
 <div className="p-3.5 border-t border-slate-200/60 dark:border-slate-800/60">
 <button
 onClick={handleLogout}
 className="flex items-center gap-3 px-4 py-3 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-2xl w-full transition-colors cursor-pointer"
 >
 <LogOut size={19} />
 <span className="text-[14px] font-semibold">{t('sidebar.logout')}</span>
 </button>
 </div>
 </div>
 </aside>
 )}

 {/* Main Content */}
 <div className="flex-1 flex flex-col min-w-0 relative h-screen overflow-hidden">
  {/* Unified Responsive Top Bar (mounts NotificationBell & StreakPill only ONCE) */}
  {!isTakeTestPage && (
  <>
    <div
      className="absolute top-5 sm:top-5 left-3.5 right-3.5 sm:left-4 sm:right-4 lg:left-auto lg:right-6 z-50 flex items-center justify-between gap-2 lg:justify-end pointer-events-none"
      style={{ top: "calc(1.25rem + var(--tg-top-offset, 0px))" }}
    >
      {/* Mobile Logo Island */}
      <Link href="/dashboard" className="relative overflow-visible lg:hidden h-10 sm:h-11 bg-white/75 dark:bg-slate-900/75 backdrop-blur-md backdrop-saturate-150 border border-white/70 dark:border-slate-800/80 rounded-full flex items-center justify-center gap-2 px-3 sm:px-4 shadow-md shadow-brand-blue/5 pointer-events-auto shrink-0">
        <NavSnowCap variant="logo-island" />
        <div className="relative w-5 h-5 flex-shrink-0">
          <LogoSantaHat size="xs" />
          <Image src="/favicon.ico" alt="Logo" fill className="object-contain" />
        </div>
        <div className="flex flex-col">
          <span className="font-brand font-black text-[13.5px] sm:text-[14.5px] text-slate-900 dark:text-white uppercase tracking-[0.11em] leading-none">
            Promax
          </span>
          <span className="text-[6.5px] font-semibold text-brand-orange tracking-[0.26em] uppercase leading-none mt-0.5 pl-[0.5px] font-sans">
            Education
          </span>
        </div>
      </Link>

      {/* Unified Status Island (Streak, Test Rejimi, Sound & Notifications) */}
      <div className="relative overflow-visible h-10 sm:h-11 lg:h-auto bg-white/75 dark:bg-slate-900/75 backdrop-blur-md backdrop-saturate-150 border border-white/70 dark:border-slate-800/80 rounded-full flex items-center justify-center gap-1 sm:gap-1.5 lg:gap-2.5 px-2 sm:px-3 lg:px-4 lg:py-2 shadow-md lg:shadow-lg shadow-brand-blue/5 pointer-events-auto transition-all duration-300 shrink-0">
        <NavSnowCap variant="status-island" />
        <StreakPill />
        <div className="hidden lg:block w-px h-5 bg-slate-200 dark:bg-slate-800" />
        <SidebarBetaWidget variant="pill" />
        <div className="hidden lg:block w-px h-5 bg-slate-200 dark:bg-slate-800" />
        <SoundToggle />
        <div className="hidden lg:block w-px h-5 bg-slate-200 dark:bg-slate-800" />
        <NotificationBell />
      </div>
    </div>
  </>
  )}

 {/* Page Content */}
 <main
   className={`flex-1 overflow-y-auto w-full relative z-0 ${isTakeTestPage ? '' : 'p-4 pt-20 pb-24 lg:p-6 lg:pt-16 lg:pb-6'}`}
   style={
     isTakeTestPage
       ? { paddingTop: "var(--tg-top-offset, 0px)" }
       : { paddingTop: "calc(5rem + var(--tg-top-offset, 0px))" }
   }
 >
 <div className={`w-full max-w-full mx-auto min-h-full ${isTakeTestPage ? 'pt-safe' : ''}`}>
 {children}
 </div>
 </main>
 </div>

 {/* Mobile Bottom Navigation (5 Primary Labeled Tabs) */}
 {!isTakeTestPage && (
 <>
 {/* Smooth Progressive Bottom Edge Blur (iOS-style glass fade behind bottom dock) */}
 <div
   aria-hidden="true"
   className="lg:hidden pointer-events-none fixed bottom-0 left-0 right-0 h-24 z-40 backdrop-blur-md bg-gradient-to-t from-white/60 via-white/25 to-transparent dark:from-slate-950/70 dark:via-slate-950/30 dark:to-transparent"
   style={{
     height: "calc(6rem + max(var(--tg-bottom-offset, 0px), env(safe-area-inset-bottom, 0px)))",
     maskImage: "linear-gradient(to top, black 50%, transparent 100%)",
     WebkitMaskImage: "linear-gradient(to top, black 50%, transparent 100%)",
   }}
 />
 <div
   className="lg:hidden fixed bottom-3 left-3.5 right-3.5 z-50 flex justify-center pointer-events-none"
   style={{ bottom: "calc(0.75rem + max(var(--tg-bottom-offset, 0px), env(safe-area-inset-bottom, 0px)))" }}
 >
 <nav
 aria-label="Asosiy navigatsiya"
 className="relative bg-white/75 dark:bg-slate-900/75 backdrop-blur-md backdrop-saturate-150 border border-white/70 dark:border-slate-800/80 px-1.5 py-1.5 rounded-[1.75rem] shadow-[0_10px_28px_rgba(15,23,42,0.08)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.4)] w-full max-w-md pointer-events-auto safe-area-pb"
 >
 <NavSnowCap variant="mobile-dock" />
 <div className="grid grid-cols-5 gap-0.5 relative">
 {mobileMenuItems.map((item) => {
 const isActive =
 item.href === '/dashboard'
 ? pathname === '/dashboard'
 : item.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
 return (
 <Link
 key={item.href}
 href={item.href}
 onMouseEnter={() => prefetchTabRoute(item.href)}
 onTouchStart={() => prefetchTabRoute(item.href)}
 className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-[1.25rem] transition-colors duration-200 active:scale-95 ${
 isActive
 ? "text-white dark:text-slate-900"
 : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
 }`}
 >
 {isActive && (
 <motion.div
 layoutId="mobile-nav-active-pill"
 className="absolute inset-0 bg-slate-900 dark:bg-white rounded-[1.25rem] shadow-xs"
 transition={{ type: "spring", stiffness: 420, damping: 32 }}
 />
 )}
 <item.icon size={19} className={`relative z-10 ${isActive ? "stroke-[2.2]" : "stroke-[1.85]"}`} />
 <span className={`relative z-10 text-[10px] leading-none tracking-tight truncate max-w-full px-0.5 ${isActive ? "font-semibold" : "font-medium"}`}>
 {item.shortName}
 </span>
 </Link>
 );
 })}
 </div>
 </nav>
 </div>
 </>
 )}
 </div>
 )}
 </>
 );
}
