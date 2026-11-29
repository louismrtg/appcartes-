import React from 'react';
import {
  BookOpen,
  Car,
  Coffee,
  Dumbbell,
  Film,
  Folder,
  Gift,
  Hammer,
  Heart,
  Home,
  Laptop,
  Lock,
  Pill,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import { FolderIconName } from '../types';

interface FolderIconProps {
  icon: FolderIconName;
  className?: string;
  duotone?: boolean;
}

export const FolderIcon: React.FC<FolderIconProps> = ({
  icon,
  className = 'w-5 h-5',
  duotone = true,
}) => {
  const fillProps = duotone
    ? { fill: 'currentColor', fillOpacity: 0.18, strokeWidth: 2 }
    : { strokeWidth: 2 };

  switch (icon) {
    case 'shopping-cart':
      return <ShoppingBag className={className} {...fillProps} />;
    case 'hammer':
      return <Hammer className={className} {...fillProps} />;
    case 'dumbbell':
      return <Dumbbell className={className} {...fillProps} />;
    case 'car':
      return <Car className={className} {...fillProps} />;
    case 'sparkles':
      return <Sparkles className={className} {...fillProps} />;
    case 'heart':
      return <Heart className={className} {...fillProps} />;
    case 'laptop':
      return <Laptop className={className} {...fillProps} />;
    case 'lock':
      return <Lock className={className} {...fillProps} />;
    case 'star':
      return <Star className={className} {...fillProps} />;
    case 'gift':
      return <Gift className={className} {...fillProps} />;
    case 'coffee':
      return <Coffee className={className} {...fillProps} />;
    case 'home':
      return <Home className={className} {...fillProps} />;
    case 'pill':
      return <Pill className={className} {...fillProps} />;
    case 'film':
      return <Film className={className} {...fillProps} />;
    case 'book':
      return <BookOpen className={className} {...fillProps} />;
    case 'folder':
    default:
      return <Folder className={className} {...fillProps} />;
  }
};

export const FOLDER_ICON_OPTIONS: { id: FolderIconName; label: string }[] = [
  { id: 'shopping-cart', label: 'Courses' },
  { id: 'hammer', label: 'Bricolage' },
  { id: 'home', label: 'Maison' },
  { id: 'dumbbell', label: 'Sport' },
  { id: 'sparkles', label: 'Mode' },
  { id: 'car', label: 'Auto' },
  { id: 'laptop', label: 'Tech' },
  { id: 'pill', label: 'Pharmacie' },
  { id: 'heart', label: 'Santé' },
  { id: 'gift', label: 'Cadeaux' },
  { id: 'coffee', label: 'Restos' },
  { id: 'film', label: 'Cinéma' },
  { id: 'book', label: 'Culture' },
  { id: 'star', label: 'Favoris' },
  { id: 'lock', label: 'Privé' },
  { id: 'folder', label: 'Dossier' },
];
