"use client";

import {
  Baby,
  Banknote,
  Bike,
  BookOpen,
  Briefcase,
  Car,
  Coffee,
  Coins,
  CreditCard,
  Dumbbell,
  Film,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  Heart,
  HeartPulse,
  Home,
  Music,
  PawPrint,
  PiggyBank,
  Pizza,
  Plane,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  getCategoryIconMeta,
  resolveCategoryIconKey,
  type CategoryIconKey,
} from "@/lib/categories/icon-catalog";

export const CATEGORY_ICON_COMPONENTS: Readonly<Record<CategoryIconKey, LucideIcon>> = {
  utensils: Utensils,
  coffee: Coffee,
  pizza: Pizza,
  car: Car,
  bike: Bike,
  plane: Plane,
  "shopping-bag": ShoppingBag,
  shirt: Shirt,
  smartphone: Smartphone,
  zap: Zap,
  wifi: Wifi,
  home: Home,
  wrench: Wrench,
  "heart-pulse": HeartPulse,
  dumbbell: Dumbbell,
  "graduation-cap": GraduationCap,
  "book-open": BookOpen,
  film: Film,
  "gamepad-2": Gamepad2,
  music: Music,
  "paw-print": PawPrint,
  baby: Baby,
  sparkles: Sparkles,
  heart: Heart,
  wallet: Wallet,
  "credit-card": CreditCard,
  tag: Tag,
  banknote: Banknote,
  gift: Gift,
  "piggy-bank": PiggyBank,
  briefcase: Briefcase,
  "trending-up": TrendingUp,
  coins: Coins,
  "hand-coins": HandCoins,
};

interface CategoryIconGlyphProps {
  iconKey: CategoryIconKey;
  className?: string;
  strokeWidth?: number;
}

export function CategoryIconGlyph({
  iconKey,
  className = "h-4 w-4",
  strokeWidth = 2,
}: CategoryIconGlyphProps) {
  switch (iconKey) {
    case "utensils":
      return <Utensils className={className} strokeWidth={strokeWidth} />;
    case "coffee":
      return <Coffee className={className} strokeWidth={strokeWidth} />;
    case "pizza":
      return <Pizza className={className} strokeWidth={strokeWidth} />;
    case "car":
      return <Car className={className} strokeWidth={strokeWidth} />;
    case "bike":
      return <Bike className={className} strokeWidth={strokeWidth} />;
    case "plane":
      return <Plane className={className} strokeWidth={strokeWidth} />;
    case "shopping-bag":
      return <ShoppingBag className={className} strokeWidth={strokeWidth} />;
    case "shirt":
      return <Shirt className={className} strokeWidth={strokeWidth} />;
    case "smartphone":
      return <Smartphone className={className} strokeWidth={strokeWidth} />;
    case "zap":
      return <Zap className={className} strokeWidth={strokeWidth} />;
    case "wifi":
      return <Wifi className={className} strokeWidth={strokeWidth} />;
    case "home":
      return <Home className={className} strokeWidth={strokeWidth} />;
    case "wrench":
      return <Wrench className={className} strokeWidth={strokeWidth} />;
    case "heart-pulse":
      return <HeartPulse className={className} strokeWidth={strokeWidth} />;
    case "dumbbell":
      return <Dumbbell className={className} strokeWidth={strokeWidth} />;
    case "graduation-cap":
      return <GraduationCap className={className} strokeWidth={strokeWidth} />;
    case "book-open":
      return <BookOpen className={className} strokeWidth={strokeWidth} />;
    case "film":
      return <Film className={className} strokeWidth={strokeWidth} />;
    case "gamepad-2":
      return <Gamepad2 className={className} strokeWidth={strokeWidth} />;
    case "music":
      return <Music className={className} strokeWidth={strokeWidth} />;
    case "paw-print":
      return <PawPrint className={className} strokeWidth={strokeWidth} />;
    case "baby":
      return <Baby className={className} strokeWidth={strokeWidth} />;
    case "sparkles":
      return <Sparkles className={className} strokeWidth={strokeWidth} />;
    case "heart":
      return <Heart className={className} strokeWidth={strokeWidth} />;
    case "wallet":
      return <Wallet className={className} strokeWidth={strokeWidth} />;
    case "credit-card":
      return <CreditCard className={className} strokeWidth={strokeWidth} />;
    case "tag":
      return <Tag className={className} strokeWidth={strokeWidth} />;
    case "banknote":
      return <Banknote className={className} strokeWidth={strokeWidth} />;
    case "gift":
      return <Gift className={className} strokeWidth={strokeWidth} />;
    case "piggy-bank":
      return <PiggyBank className={className} strokeWidth={strokeWidth} />;
    case "briefcase":
      return <Briefcase className={className} strokeWidth={strokeWidth} />;
    case "trending-up":
      return <TrendingUp className={className} strokeWidth={strokeWidth} />;
    case "coins":
      return <Coins className={className} strokeWidth={strokeWidth} />;
    case "hand-coins":
      return <HandCoins className={className} strokeWidth={strokeWidth} />;
  }
}

interface CategoryIconBadgeProps {
  icon?: string | null;
  categoryName: string;
  categoryType?: "expense" | "income";
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<
  NonNullable<CategoryIconBadgeProps["size"]>,
  { box: string; icon: string; stroke: number }
> = {
  xs: { box: "h-6 w-6 rounded-lg", icon: "h-3.5 w-3.5", stroke: 2.1 },
  sm: { box: "h-8 w-8 rounded-xl", icon: "h-4 w-4", stroke: 2 },
  md: { box: "h-10 w-10 rounded-xl", icon: "h-5 w-5", stroke: 2 },
  lg: { box: "h-12 w-12 rounded-2xl", icon: "h-6 w-6", stroke: 2 },
};

export function CategoryIconBadge({
  icon,
  categoryName,
  categoryType = "expense",
  size = "sm",
  className = "",
}: CategoryIconBadgeProps) {
  const iconKey = resolveCategoryIconKey(icon, categoryName, categoryType);
  const meta = getCategoryIconMeta(iconKey);
  const sz = SIZE_CLASSES[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ring-1 ring-inset ${sz.box} ${meta.bgClass} ${meta.textClass} ${meta.ringClass} ${className}`}
      aria-hidden="true"
    >
      <CategoryIconGlyph
        iconKey={iconKey}
        className={sz.icon}
        strokeWidth={sz.stroke}
      />
    </span>
  );
}
