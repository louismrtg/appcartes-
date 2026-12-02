import { BarcodeFormat, FrenchBrand } from '../types';

type BrandTuple = [
  id: string,
  name: string,
  domain: string,
  category: string,
  defaultFolderId: string,
  primaryColor: string,
  secondaryColor: string,
  defaultFormat?: BarcodeFormat,
  textColor?: string,
  extraKeywords?: string[],
  aliases?: string[],
];

/**
 * Logos vectoriels SVG et PNG HD embarqués dans public/logos/.
 * Vérifiés hors-ligne sans aucune dépendance réseau.
 */
const LOCAL_LOGO_FILES: Record<string, string> = {
  'leclerc': 'leclerc.svg',
  'carrefour': 'carrefour.svg',
  'intermarche': 'intermarche.svg',
  'super-u': 'super-u.svg',
  'auchan': 'auchan.svg',
  'lidl': 'lidl.svg',
  'aldi': 'aldi.svg',
  'monoprix': 'monoprix.svg',
  'franprix': 'franprix.svg',
  'picard': 'picard.png',
  'grand-frais': 'grand-frais.png',
  'biocoop': 'biocoop.svg',
  'action': 'action.svg',
  'gifi': 'gifi.png',
  'leroy-merlin': 'leroy-merlin.svg',
  'castorama': 'castorama.svg',
  'brico-depot': 'brico-depot.svg',
  'bricomarche': 'bricomarche.svg',
  'mr-bricolage': 'mr-bricolage.svg',
  'jardiland': 'jardiland.png',
  'gamm-vert': 'gamm-vert.png',
  'ikea': 'ikea.svg',
  'conforama': 'conforama.svg',
  'but': 'but.svg',
  'maisons-du-monde': 'maisons-du-monde.svg',
  'decathlon': 'decathlon.svg',
  'intersport': 'intersport.svg',
  'cultura': 'cultura.svg',
  'fnac': 'fnac.svg',
  'darty': 'darty.svg',
  'boulanger': 'boulanger.svg',
  'pathe': 'pathe.png',
  'kiabi': 'kiabi.svg',
  'hm': 'hm.svg',
  'sephora': 'sephora.svg',
  'yves-rocher': 'yves-rocher.svg',
  'norauto': 'norauto.svg',
  'feu-vert': 'feu-vert.png',
  'totalenergies': 'totalenergies.svg',
  'sncf': 'sncf.png',
  'mcdonalds': 'mcdonalds.svg',
  'burger-king': 'burger-king.svg',
};

/**
 * Redirection des anciens brandId fusionnés (cartes déjà enregistrées chez l'utilisateur).
 */
export const LEGACY_BRAND_ID_MAP: Record<string, string> = {
  'carrefour-market': 'carrefour',
  'carrefour-city': 'carrefour',
  'hyper-u': 'super-u',
  'u-express': 'super-u',
  'ibis': 'accor',
};

const RAW_BRANDS: BrandTuple[] = [
  // Grande Distribution & Alimentaire
  [
    'leclerc',
    'E.Leclerc',
    'e.leclerc',
    'Supermarchés',
    'folder-supermarches',
    '#0055A4',
    '#00356B',
    'EAN_13',
    '#FFFFFF',
    ['leclerc', 'drive', 'ticket'],
    [
      'Leclerc',
      'E.Leclerc Drive',
      'E.Leclerc Express',
      'Leclerc Express',
      'Leclerc Drive',
      'Espace Culturel E.Leclerc',
      'Brico E.Leclerc',
    ],
  ],
  [
    'carrefour',
    'Carrefour',
    'carrefour.fr',
    'Supermarchés',
    'folder-supermarches',
    '#004E9E',
    '#C8102E',
    'EAN_13',
    '#FFFFFF',
    ['club'],
    [
      'Carrefour Market',
      'Carrefour City',
      'Carrefour Contact',
      'Carrefour Express',
      'Carrefour Drive',
      'Carrefour Bio',
      'Carrefour Montagne',
      'Carrefour Proximité',
    ],
  ],
  [
    'intermarche',
    'Intermarché',
    'intermarche.com',
    'Supermarchés',
    'folder-supermarches',
    '#C8102E',
    '#7F1D1D',
    'EAN_13',
    '#FFFFFF',
    ['mousquetaires'],
    [
      'Intermarché Super',
      'Intermarché Hyper',
      'Intermarché Express',
      'Intermarché Contact',
      'Intermarché Drive',
    ],
  ],
  [
    'super-u',
    'Magasins U',
    'coursesu.com',
    'Supermarchés',
    'folder-supermarches',
    '#0066B3',
    '#003D6B',
    'EAN_13',
    '#FFFFFF',
    ['cooperative u', 'carte u', 'magasins-u.com'],
    ['Super U', 'Hyper U', 'U Express', 'Utile', 'Courses U', 'Marché U', 'U Drive'],
  ],
  [
    'auchan',
    'Auchan',
    'auchan.fr',
    'Supermarchés',
    'folder-supermarches',
    '#E0001B',
    '#881337',
    'EAN_13',
    '#FFFFFF',
    ['waaoh'],
    ['Auchan Supermarché', 'Auchan Hypermarché', 'Auchan Drive', 'My Auchan', 'Auchan Piéton', 'Auchan City'],
  ],
  [
    'lidl',
    'Lidl',
    'lidl.fr',
    'Supermarchés',
    'folder-supermarches',
    '#0050AA',
    '#00306B',
    'QR_CODE',
    '#FFFFFF',
    ['lidl plus'],
    ['Lidl Plus'],
  ],
  ['aldi', 'Aldi', 'aldi.fr', 'Supermarchés', 'folder-supermarches', '#002F6C', '#005596', 'EAN_13', '#FFFFFF', ['discount']],
  [
    'monoprix',
    'Monoprix',
    'monoprix.fr',
    'Supermarchés',
    'folder-supermarches',
    '#D91A2A',
    '#7F1D1D',
    'EAN_13',
    '#FFFFFF',
    ['monop'],
    ["Monop'", "Monop'daily", "Monop'station", "Monop'beauty"],
  ],
  ['franprix', 'Franprix', 'franprix.fr', 'Supermarchés', 'folder-supermarches', '#EA580C', '#9A3412', 'EAN_13', '#FFFFFF', ['bibi']],
  [
    'casino',
    'Casino',
    'casino.fr',
    'Supermarchés',
    'folder-supermarches',
    '#15803D',
    '#064E3B',
    'EAN_13',
    '#FFFFFF',
    ['geant'],
    ['Géant Casino', 'Casino Shop', 'Casino Supermarché', 'Petit Casino', 'Vival', 'Spar'],
  ],
  ['match', 'Supermarchés Match', 'match.fr', 'Supermarchés', 'folder-supermarches', '#DC2626', '#7F1D1D', 'EAN_13', '#FFFFFF', ['match']],
  ['picard', 'Picard', 'picard.fr', 'Alimentaire', 'folder-supermarches', '#0F2B46', '#1E3A5F', 'EAN_13', '#FFFFFF', ['surgeles']],
  ['grand-frais', 'Grand Frais', 'grandfrais.com', 'Alimentaire', 'folder-supermarches', '#15803D', '#14532D', 'EAN_13', '#FFFFFF', ['marche', 'primeur']],
  ['biocoop', 'Biocoop', 'biocoop.fr', 'Bio', 'folder-supermarches', '#4D7C0F', '#365314', 'EAN_13', '#FFFFFF', ['bio']],
  ['la-vie-claire', 'La Vie Claire', 'lavieclaire.com', 'Bio', 'folder-supermarches', '#65A30D', '#3F6212', 'EAN_13', '#FFFFFF', ['bio']],
  ['naturalia', 'Naturalia', 'naturalia.fr', 'Bio', 'folder-supermarches', '#16A34A', '#064E3B', 'EAN_13', '#FFFFFF', ['bio']],
  ['action', 'Action', 'action.com', 'Bazar & Maison', 'folder-supermarches', '#0B3D91', '#062052', 'QR_CODE', '#FFFFFF', ['mon action']],
  ['gifi', 'GiFi', 'gifi.fr', 'Bazar & Maison', 'folder-supermarches', '#DB2777', '#831843', 'EAN_13', '#FFFFFF', ['vip']],
  ['centrakor', 'Centrakor', 'centrakor.com', 'Bazar & Maison', 'folder-supermarches', '#DC2626', '#7F1D1D', 'EAN_13', '#FFFFFF', ['deco']],
  ['stokomani', 'Stokomani', 'stokomani.fr', 'Bazar & Maison', 'folder-supermarches', '#2563EB', '#1E3A8A', 'EAN_13', '#FFFFFF', ['destockage']],
  ['noz', 'Noz', 'noz.fr', 'Bazar & Maison', 'folder-supermarches', '#E11D48', '#881337', 'CODE_128', '#FFFFFF', ['destockage']],
  ['thiriet', 'Maison Thiriet', 'thiriet.com', 'Alimentaire', 'folder-supermarches', '#0369A1', '#0C4A6E', 'EAN_13', '#FFFFFF', ['surgeles']],
  ['nicolas', 'Nicolas', 'nicolas.com', 'Alimentaire', 'folder-supermarches', '#7F1D1D', '#450A0A', 'EAN_13', '#FFFFFF', ['vin', 'caviste']],
  ['metro', 'METRO France', 'metro.fr', 'Grossiste', 'folder-supermarches', '#003878', '#001F4D', 'CODE_128', '#FFFFFF', ['pro']],
  ['normal', 'Normal', 'normal.eu', 'Bazar & Beauté', 'folder-supermarches', '#0F766E', '#134E4A', 'QR_CODE', '#FFFFFF', ['bazar']],
  ['zeeman', 'Zeeman', 'zeeman.com', 'Bazar & Textile', 'folder-supermarches', '#0284C7', '#1E3A8A', 'EAN_13', '#FFFFFF', ['textile']],
  ['bm-france', 'B&M France', 'bmstores.fr', 'Bazar & Maison', 'folder-supermarches', '#0369A1', '#0F172A', 'EAN_13', '#FFFFFF', ['babou', 'bazar']],
  ['hema', 'HEMA', 'hema.com', 'Maison & Bazar', 'folder-supermarches', '#DC2626', '#7F1D1D', 'QR_CODE', '#FFFFFF', ['papeterie']],

  // Bricolage, Jardinage & Maison
  ['leroy-merlin', 'Leroy Merlin', 'leroymerlin.fr', 'Bricolage', 'folder-bricolage', '#589C12', '#3F6212', 'EAN_13', '#FFFFFF', ['carte maison']],
  ['castorama', 'Castorama', 'castorama.fr', 'Bricolage', 'folder-bricolage', '#0078D7', '#004A8F', 'EAN_13', '#FFFFFF', ['casto']],
  ['brico-depot', 'Brico Dépôt', 'bricodepot.fr', 'Bricolage', 'folder-bricolage', '#DC2626', '#7F1D1D', 'CODE_128', '#FFFFFF', ['depot']],
  [
    'bricomarche',
    'Bricomarché',
    'bricomarche.com',
    'Bricolage',
    'folder-bricolage',
    '#B91C1C',
    '#1E293B',
    'EAN_13',
    '#FFFFFF',
    ['mousquetaires'],
    ['Bricomarché', 'Bricocash', 'Brico Cash'],
  ],
  ['bricorama', 'Bricorama', 'bricorama.fr', 'Bricolage', 'folder-bricolage', '#EA580C', '#9A3412', 'EAN_13', '#FFFFFF', ['bricolage']],
  ['mr-bricolage', 'Mr.Bricolage', 'mr-bricolage.fr', 'Bricolage', 'folder-bricolage', '#B91C1C', '#1F2937', 'EAN_13', '#FFFFFF', ['bricolage']],
  ['weldom', 'Weldom', 'weldom.fr', 'Bricolage', 'folder-bricolage', '#E11D48', '#1E293B', 'EAN_13', '#FFFFFF', ['adeo']],
  ['gedimat', 'Gedimat', 'gedimat.fr', 'Matériaux', 'folder-bricolage', '#D97706', '#78350F', 'CODE_128', '#FFFFFF', ['materiaux']],
  ['point-p', 'Point.P', 'pointp.fr', 'Matériaux', 'folder-bricolage', '#EA580C', '#7C2D12', 'CODE_128', '#FFFFFF', ['saint gobain']],
  ['jardiland', 'Jardiland', 'jardiland.com', 'Jardinage', 'folder-bricolage', '#15803D', '#064E3B', 'EAN_13', '#FFFFFF', ['plantes', 'animaux']],
  ['truffaut', 'Truffaut', 'truffaut.com', 'Jardinage', 'folder-bricolage', '#166534', '#14532D', 'EAN_13', '#FFFFFF', ['jardin']],
  ['gamm-vert', 'Gamm vert', 'gammvert.fr', 'Jardinage', 'folder-bricolage', '#4D7C0F', '#1A2E05', 'EAN_13', '#FFFFFF', ['jardin']],
  ['botanic', 'Botanic', 'botanic.com', 'Jardinage', 'folder-bricolage', '#3F6212', '#1A2E05', 'EAN_13', '#FFFFFF', ['bio', 'jardin']],
  ['ikea', 'IKEA', 'ikea.com', 'Maison', 'folder-bricolage', '#0058A3', '#003B70', 'EAN_13', '#FFFFFF', ['ikea family']],
  ['conforama', 'Conforama', 'conforama.fr', 'Maison', 'folder-bricolage', '#DC2626', '#7F1D1D', 'EAN_13', '#FFFFFF', ['meubles']],
  ['but', 'BUT', 'but.fr', 'Maison', 'folder-bricolage', '#E11D48', '#881337', 'EAN_13', '#FFFFFF', ['meubles']],
  ['maisons-du-monde', 'Maisons du Monde', 'maisonsdumonde.com', 'Maison', 'folder-bricolage', '#334155', '#0F172A', 'EAN_13', '#FFFFFF', ['deco']],
  ['alinea', 'Alinéa', 'alinea.com', 'Maison', 'folder-bricolage', '#0F766E', '#134E4A', 'EAN_13', '#FFFFFF', ['deco']],
  ['la-redoute', 'La Redoute', 'laredoute.fr', 'Maison & Mode', 'folder-bricolage', '#1E293B', '#0F172A', 'CODE_128', '#FFFFFF', ['redoute']],
  ['maxi-zoo', 'Maxi Zoo', 'maxizoo.fr', 'Animalerie', 'folder-bricolage', '#15803D', '#052E16', 'QR_CODE', '#FFFFFF', ['animaux', 'chien', 'chat']],
  ['animalis', 'Animalis', 'animalis.com', 'Animalerie', 'folder-bricolage', '#0284C7', '#0C4A6E', 'EAN_13', '#FFFFFF', ['animaux']],
  ['jysk', 'JYSK', 'jysk.fr', 'Maison', 'folder-bricolage', '#1E40AF', '#0F172A', 'CODE_128', '#FFFFFF', ['literie', 'meubles']],
  ['bureau-vallee', 'Bureau Vallée', 'bureau-vallee.fr', 'Papeterie', 'folder-bricolage', '#0369A1', '#0C4A6E', 'EAN_13', '#FFFFFF', ['fournitures', 'bureau']],
  ['top-office', 'Top Office', 'top-office.com', 'Papeterie', 'folder-bricolage', '#DC2626', '#7F1D1D', 'EAN_13', '#FFFFFF', ['bureau']],

  // Sport, Culture & Tech
  ['decathlon', 'Decathlon', 'decathlon.fr', 'Sport', 'folder-sport', '#0082C3', '#004F80', 'EAN_13', '#FFFFFF', ['sport']],
  ['intersport', 'Intersport', 'intersport.fr', 'Sport', 'folder-sport', '#1D4ED8', '#991B1B', 'EAN_13', '#FFFFFF', ['team']],
  ['sport-2000', 'Sport 2000', 'sport2000.fr', 'Sport', 'folder-sport', '#B91C1C', '#1E293B', 'EAN_13', '#FFFFFF', ['sport']],
  ['jd-sports', 'JD Sports', 'jdsports.fr', 'Sport', 'folder-sport', '#18181B', '#09090B', 'QR_CODE', '#FFFFFF', ['baskets']],
  ['foot-locker', 'Foot Locker', 'footlocker.fr', 'Sport', 'folder-sport', '#111827', '#7F1D1D', 'QR_CODE', '#FFFFFF', ['baskets']],
  ['courir', 'Courir', 'courir.com', 'Sport', 'folder-sport', '#1E293B', '#0F172A', 'EAN_13', '#FFFFFF', ['sneakers']],
  ['nike', 'Nike', 'nike.com', 'Sport', 'folder-sport', '#111827', '#000000', 'QR_CODE', '#FFFFFF', ['member']],
  ['adidas', 'Adidas', 'adidas.fr', 'Sport', 'folder-sport', '#0F172A', '#000000', 'QR_CODE', '#FFFFFF', ['adiclub']],
  ['cultura', 'Cultura', 'cultura.com', 'Culture', 'folder-sport', '#0284C7', '#1E3A8A', 'EAN_13', '#FFFFFF', ['livres', 'loisirs']],
  ['fnac', 'Fnac', 'fnac.com', 'Tech & Culture', 'folder-sport', '#C58B00', '#78350F', 'EAN_13', '#FFFFFF', ['livres'], ['Fnac+', 'Fnac Connect']],
  ['darty', 'Darty', 'darty.com', 'Tech & Maison', 'folder-sport', '#D81E05', '#7F1D1D', 'EAN_13', '#FFFFFF', ['electromenager']],
  ['boulanger', 'Boulanger', 'boulanger.com', 'Tech & Maison', 'folder-sport', '#EA580C', '#9A3412', 'EAN_13', '#FFFFFF', ['club']],
  ['micromania', 'Micromania-Zing', 'micromania.fr', 'Jeux vidéo', 'folder-sport', '#1D4ED8', '#0F172A', 'EAN_13', '#FFFFFF', ['megacarte']],
  ['nature-decouvertes', 'Nature & Découvertes', 'natureetdecouvertes.com', 'Loisirs', 'folder-sport', '#4D7C0F', '#14532D', 'EAN_13', '#FFFFFF', ['cadeaux']],
  ['pathe', 'Pathé Cinémas', 'pathe.fr', 'Cinéma', 'folder-sport', '#B45309', '#451A03', 'QR_CODE', '#FFFFFF', ['cinepass'], ['Pathé', 'Gaumont', 'Pathé Gaumont', 'Cinémas Pathé']],
  ['ugc', 'UGC Illimité', 'ugc.fr', 'Cinéma', 'folder-sport', '#1E40AF', '#0F172A', 'CODE_128', '#FFFFFF', ['cinema']],
  ['cgr', 'CGR Cinémas', 'cgrcinemas.fr', 'Cinéma', 'folder-sport', '#B91C1C', '#450A0A', 'QR_CODE', '#FFFFFF', ['cinema']],
  ['king-jouet', 'King Jouet', 'king-jouet.com', 'Jouets', 'folder-sport', '#2563EB', '#1E3A8A', 'EAN_13', '#FFFFFF', ['jouets'], ['Maxi Toys']],
  ['joueclub', 'JouéClub', 'joueclub.fr', 'Jouets', 'folder-sport', '#0369A1', '#0C4A6E', 'EAN_13', '#FFFFFF', ['jouets']],
  ['ldlc', 'LDLC', 'ldlc.com', 'High-Tech', 'folder-sport', '#0055A4', '#0F172A', 'CODE_128', '#FFFFFF', ['informatique']],
  ['basic-fit', 'Basic-Fit', 'basic-fit.com', 'Fitness', 'folder-sport', '#EA580C', '#7C2D12', 'QR_CODE', '#FFFFFF', ['salle de sport', 'musculation']],
  ['fitness-park', 'Fitness Park', 'fitnesspark.fr', 'Fitness', 'folder-sport', '#B45309', '#111827', 'QR_CODE', '#FFFFFF', ['salle de sport']],
  ['keepcool', 'Keepcool', 'keepcool.fr', 'Fitness', 'folder-sport', '#DB2777', '#831843', 'QR_CODE', '#FFFFFF', ['salle de sport']],
  ['orange-bleue', "L'Orange Bleue", 'lorangebleue.fr', 'Fitness', 'folder-sport', '#0284C7', '#0C4A6E', 'QR_CODE', '#FFFFFF', ['salle de sport']],

  // Mode, Beauté & Santé
  ['kiabi', 'Kiabi', 'kiabi.com', 'Mode', 'folder-mode', '#0056A3', '#003366', 'EAN_13', '#FFFFFF', ['vetements', 'famille']],
  ['gemo', 'Gémo', 'gemo.fr', 'Mode', 'folder-mode', '#E11D48', '#881337', 'EAN_13', '#FFFFFF', ['chaussures']],
  ['la-halle', 'La Halle', 'lahalle.com', 'Mode', 'folder-mode', '#1E293B', '#0F172A', 'EAN_13', '#FFFFFF', ['mode']],
  ['hm', 'H&M', 'hm.com', 'Mode', 'folder-mode', '#B91C1C', '#450A0A', 'QR_CODE', '#FFFFFF', ['member']],
  ['zara', 'Zara', 'zara.com', 'Mode', 'folder-mode', '#18181B', '#09090B', 'QR_CODE', '#FFFFFF', ['mode']],
  ['primark', 'Primark', 'primark.com', 'Mode', 'folder-mode', '#0284C7', '#0C4A6E', 'QR_CODE', '#FFFFFF', ['vetements']],
  ['c-and-a', 'C&A', 'c-and-a.com', 'Mode', 'folder-mode', '#DC2626', '#7F1D1D', 'QR_CODE', '#FFFFFF', ['vetements']],
  ['mango', 'Mango', 'mango.com', 'Mode', 'folder-mode', '#18181B', '#09090B', 'QR_CODE', '#FFFFFF', ['mode']],
  ['bonobo', 'Bonobo', 'bonoboplanet.com', 'Mode', 'folder-mode', '#0F766E', '#134E4A', 'EAN_13', '#FFFFFF', ['jeans']],
  ['devred', 'Devred 1902', 'devred.com', 'Mode Homme', 'folder-mode', '#1E293B', '#0F172A', 'EAN_13', '#FFFFFF', ['homme']],
  ['uniqlo', 'Uniqlo', 'uniqlo.com', 'Mode', 'folder-mode', '#DC2626', '#7F1D1D', 'QR_CODE', '#FFFFFF', ['mode']],
  ['celio', 'Celio', 'celio.com', 'Mode Homme', 'folder-mode', '#0F172A', '#334155', 'EAN_13', '#FFFFFF', ['homme']],
  ['jules', 'Jules', 'jules.com', 'Mode Homme', 'folder-mode', '#1E293B', '#0F172A', 'EAN_13', '#FFFFFF', ['homme']],
  ['armand-thiery', 'Armand Thiery', 'armandthiery.fr', 'Mode', 'folder-mode', '#1E3A8A', '#0F172A', 'EAN_13', '#FFFFFF', ['homme', 'femme']],
  ['etam', 'Etam', 'etam.com', 'Mode Femme', 'folder-mode', '#0F172A', '#334155', 'EAN_13', '#FFFFFF', ['lingerie']],
  ['okaidi', 'Okaïdi', 'okaidi.fr', 'Enfants', 'folder-mode', '#0284C7', '#0C4A6E', 'EAN_13', '#FFFFFF', ['enfants']],
  ['orchestra', 'Orchestra', 'orchestra.fr', 'Enfants', 'folder-mode', '#D97706', '#78350F', 'EAN_13', '#FFFFFF', ['club', 'bebe']],
  ['galeries-lafayette', 'Galeries Lafayette', 'galerieslafayette.com', 'Grands Magasins', 'folder-mode', '#18181B', '#09090B', 'EAN_13', '#FFFFFF', ['mes galeries']],
  ['printemps', 'Printemps', 'printemps.com', 'Grands Magasins', 'folder-mode', '#27272A', '#09090B', 'EAN_13', '#FFFFFF', ['club']],
  ['besson', 'Besson Chaussures', 'besson-chaussures.com', 'Chaussures', 'folder-mode', '#1E293B', '#0F172A', 'EAN_13', '#FFFFFF', ['chaussures']],
  ['eram', 'Eram', 'eram.fr', 'Chaussures', 'folder-mode', '#334155', '#0F172A', 'EAN_13', '#FFFFFF', ['chaussures']],
  ['sephora', 'Sephora', 'sephora.fr', 'Beauté', 'folder-mode', '#111827', '#000000', 'EAN_13', '#FFFFFF', ['parfum', 'gold', 'black']],
  ['marionnaud', 'Marionnaud', 'marionnaud.fr', 'Beauté', 'folder-mode', '#6D28D9', '#3B0764', 'EAN_13', '#FFFFFF', ['parfum']],
  ['nocibe', 'Nocibé', 'nocibe.fr', 'Beauté', 'folder-mode', '#BE185D', '#500724', 'EAN_13', '#FFFFFF', ['parfum']],
  ['yves-rocher', 'Yves Rocher', 'yves-rocher.fr', 'Beauté', 'folder-mode', '#4D7C0F', '#1A2E05', 'EAN_13', '#FFFFFF', ['cosmetique']],
  ['kiko', 'Kiko Milano', 'kikocosmetics.com', 'Beauté', 'folder-mode', '#881337', '#4C0519', 'QR_CODE', '#FFFFFF', ['maquillage']],
  ['rituals', 'Rituals', 'rituals.com', 'Beauté', 'folder-mode', '#1C1917', '#0C0A09', 'QR_CODE', '#FFFFFF', ['bien-etre']],
  ['grand-optical', 'GrandOptical', 'grandoptical.com', 'Optique', 'folder-mode', '#1D4ED8', '#0F172A', 'CODE_128', '#FFFFFF', ['lunettes']],
  ['atol', 'Atol les Opticiens', 'opticiens-atol.com', 'Optique', 'folder-mode', '#0284C7', '#0C4A6E', 'CODE_128', '#FFFFFF', ['lunettes']],
  ['lissac', 'Lissac', 'lissac.fr', 'Optique', 'folder-mode', '#DC2626', '#7F1D1D', 'CODE_128', '#FFFFFF', ['lunettes']],
  ['ecouter-voir', 'Écouter Voir', 'ecoutervoir.fr', 'Optique & Audition', 'folder-mode', '#0F766E', '#134E4A', 'CODE_128', '#FFFFFF', ['lunettes', 'sante']],
  ['optical-center', 'Optical Center', 'optical-center.fr', 'Optique', 'folder-mode', '#0369A1', '#0C4A6E', 'CODE_128', '#FFFFFF', ['lunettes']],
  ['afflelou', 'Alain Afflelou', 'afflelou.com', 'Optique', 'folder-mode', '#0F172A', '#1E293B', 'CODE_128', '#FFFFFF', ['lunettes']],
  ['krys', 'Krys', 'krys.com', 'Optique', 'folder-mode', '#0284C7', '#075985', 'CODE_128', '#FFFFFF', ['lunettes']],
  ['generale-optique', "Générale d'Optique", 'generale-optique.com', 'Optique', 'folder-mode', '#2563EB', '#1E3A8A', 'CODE_128', '#FFFFFF', ['lunettes']],
  ['pharmacie', 'Pharmacie Lafayette', 'pharmacielafayette.com', 'Santé', 'folder-mode', '#059669', '#064E3B', 'CODE_128', '#FFFFFF', ['sante', 'para']],

  // Auto, Mobilité, Carburant, Voyages & Restauration
  ['norauto', 'Norauto', 'norauto.fr', 'Auto', 'folder-auto', '#0056A3', '#003060', 'EAN_13', '#FFFFFF', ['voiture', 'pneus']],
  ['feu-vert', 'Feu Vert', 'feuvert.fr', 'Auto', 'folder-auto', '#15803D', '#052E16', 'EAN_13', '#FFFFFF', ['voiture']],
  ['speedy', 'Speedy', 'speedy.fr', 'Auto', 'folder-auto', '#1D4ED8', '#1E3A8A', 'CODE_128', '#FFFFFF', ['entretien']],
  ['midas', 'Midas', 'midas.fr', 'Auto', 'folder-auto', '#B45309', '#451A03', 'CODE_128', '#FFFFFF', ['garage']],
  ['carter-cash', 'Carter-Cash', 'carter-cash.com', 'Auto', 'folder-auto', '#DC2626', '#7F1D1D', 'CODE_128', '#FFFFFF', ['pieces']],
  ['roady', 'Roady', 'roady.fr', 'Auto', 'folder-auto', '#B91C1C', '#1E293B', 'EAN_13', '#FFFFFF', ['mousquetaires', 'garage']],
  ['point-s', 'Point S', 'points.fr', 'Auto', 'folder-auto', '#15803D', '#052E16', 'CODE_128', '#FFFFFF', ['pneus']],
  ['euromaster', 'Euromaster', 'euromaster.fr', 'Auto', 'folder-auto', '#0284C7', '#0C4A6E', 'CODE_128', '#FFFFFF', ['pneus']],
  ['carglass', 'Carglass', 'carglass.fr', 'Auto', 'folder-auto', '#DC2626', '#7F1D1D', 'CODE_128', '#FFFFFF', ['pare-brise']],
  ['idfm', 'Île-de-France Mobilités', 'iledefrance-mobilites.fr', 'Transport', 'folder-auto', '#0284C7', '#1E3A8A', 'QR_CODE', '#FFFFFF', ['navigo', 'ratp', 'metro']],
  [
    'totalenergies',
    'TotalEnergies',
    'totalenergies.fr',
    'Carburant',
    'folder-auto',
    '#DC2626',
    '#1D4ED8',
    'CODE_128',
    '#FFFFFF',
    ['club', 'essence'],
    ['Total', 'Total Access', 'TotalEnergies Access'],
  ],
  ['esso', 'Esso', 'esso.fr', 'Carburant', 'folder-auto', '#DC2626', '#1E3A8A', 'EAN_13', '#FFFFFF', ['extras', 'carburant']],
  ['shell', 'Shell', 'shell.fr', 'Carburant', 'folder-auto', '#B91C1C', '#78350F', 'CODE_128', '#FFFFFF', ['carburant']],
  ['avia', 'AVIA', 'avia-france.fr', 'Carburant', 'folder-auto', '#DC2626', '#7F1D1D', 'CODE_128', '#FFFFFF', ['station']],
  ['ulys', 'Vinci Autoroutes (Ulys)', 'ulys.com', 'Mobilité', 'folder-auto', '#0369A1', '#0F172A', 'CODE_128', '#FFFFFF', ['telepeage']],
  [
    'sncf',
    'SNCF Connect',
    'sncf-connect.com',
    'Transport',
    'folder-auto',
    '#6D28D9',
    '#3B0764',
    'QR_CODE',
    '#FFFFFF',
    ['train', 'avantage'],
    ['SNCF', 'TGV INOUI', 'OUIGO'],
  ],
  [
    'air-france',
    'Air France (Flying Blue)',
    'airfrance.fr',
    'Transport',
    'folder-auto',
    '#002157',
    '#001133',
    'QR_CODE',
    '#FFFFFF',
    ['avion'],
    ['Air France', 'Flying Blue', 'KLM'],
  ],
  [
    'accor',
    'Accor Live Limitless',
    'accor.com',
    'Hôtels',
    'folder-auto',
    '#1E293B',
    '#0F172A',
    'QR_CODE',
    '#FFFFFF',
    ['hotel'],
    [
      'Accor',
      'ALL - Accor Live Limitless',
      'Ibis',
      'Ibis Hotels',
      'Ibis Budget',
      'Ibis Styles',
      'Novotel',
      'Mercure',
      'Pullman',
      'Sofitel',
      'Adagio',
    ],
  ],
  ['b-and-b', 'B&B Hotels', 'hotel-bb.com', 'Hôtels', 'folder-auto', '#0284C7', '#0C4A6E', 'QR_CODE', '#FFFFFF', ['hotel']],
  [
    'mcdonalds',
    "McDonald's",
    'mcdonalds.fr',
    'Restauration',
    'folder-auto',
    '#15803D',
    '#052E16',
    'QR_CODE',
    '#FFFFFF',
    ['mcdo'],
    ['McDo', 'McDonalds'],
  ],
  ['burger-king', 'Burger King', 'burgerking.fr', 'Restauration', 'folder-auto', '#C2410C', '#7C2D12', 'QR_CODE', '#FFFFFF', ['king', 'bk']],
  ['kfc', 'KFC France', 'kfc.fr', 'Restauration', 'folder-auto', '#B91C1C', '#450A0A', 'QR_CODE', '#FFFFFF', ['poulet']],
  ['starbucks', 'Starbucks', 'starbucks.fr', 'Restauration', 'folder-auto', '#047857', '#022C22', 'QR_CODE', '#FFFFFF', ['cafe']],
  ['paul', 'PAUL', 'paul.fr', 'Boulangerie', 'folder-auto', '#18181B', '#09090B', 'QR_CODE', '#FFFFFF', ['boulangerie']],
  ['brioche-doree', 'Brioche Dorée', 'briochedoree.fr', 'Boulangerie', 'folder-auto', '#B45309', '#451A03', 'QR_CODE', '#FFFFFF', ['boulangerie']],
  ['marie-blachere', 'Marie Blachère', 'marieblachere.com', 'Boulangerie', 'folder-auto', '#9A3412', '#431407', 'QR_CODE', '#FFFFFF', ['pain']],
  ['flunch', 'Flunch', 'flunch.fr', 'Restauration', 'folder-auto', '#E11D48', '#881337', 'EAN_13', '#FFFFFF', ['restaurant']],
  ['buffalo-grill', 'Buffalo Grill', 'buffalo-grill.fr', 'Restauration', 'folder-auto', '#991B1B', '#450A0A', 'QR_CODE', '#FFFFFF', ['restaurant']],
  ['ange', 'Boulangerie Ange', 'boulangerie-ange.fr', 'Boulangerie', 'folder-auto', '#0284C7', '#0C4A6E', 'QR_CODE', '#FFFFFF', ['pain', 'boulangerie']],
  ['columbus-cafe', 'Columbus Café', 'columbuscafe.com', 'Café', 'folder-auto', '#451A03', '#1C1917', 'QR_CODE', '#FFFFFF', ['cafe']],
  ['quick', 'Quick', 'quick.fr', 'Restauration', 'folder-auto', '#DC2626', '#7F1D1D', 'QR_CODE', '#FFFFFF', ['burger']],
  ['dominos', "Domino's Pizza", 'dominos.fr', 'Restauration', 'folder-auto', '#006491', '#E31837', 'QR_CODE', '#FFFFFF', ['pizza']],
];

export const FRENCH_BRANDS: FrenchBrand[] = RAW_BRANDS.map(
  ([
    id,
    name,
    domain,
    category,
    defaultFolderId,
    primaryColor,
    secondaryColor,
    defaultFormat = 'EAN_13',
    textColor = '#FFFFFF',
    extraKeywords = [],
    aliases = [],
  ]) => ({
    id,
    name,
    domain,
    category,
    defaultFolderId,
    primaryColor,
    secondaryColor,
    textColor,
    defaultFormat,
    aliases: aliases.length > 0 ? aliases : undefined,
    localLogo: LOCAL_LOGO_FILES[id],
    keywords: Array.from(
      new Set([
        name.toLowerCase(),
        domain.toLowerCase(),
        category.toLowerCase(),
        ...extraKeywords.map((k) => k.toLowerCase()),
        ...aliases.map((a) => a.toLowerCase()),
      ])
    ),
  })
);

function normalizeKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function findBrandById(brandId: string): FrenchBrand | undefined {
  const canonicalId = LEGACY_BRAND_ID_MAP[brandId] ?? brandId;
  return FRENCH_BRANDS.find((b) => b.id === canonicalId);
}

export function findBrandForCard(
  brandName: string,
  domain?: string,
  brandId?: string
): FrenchBrand | undefined {
  if (brandId) {
    const byId = findBrandById(brandId);
    if (byId) return byId;
  }

  const cleanDomain = (domain || '').trim().toLowerCase().replace(/^www\./, '');
  if (cleanDomain) {
    const byDomain = FRENCH_BRANDS.find(
      (b) => b.domain.toLowerCase().replace(/^www\./, '') === cleanDomain
    );
    if (byDomain) return byDomain;
  }

  const normName = normalizeKey(brandName || '');
  if (!normName) return undefined;

  return FRENCH_BRANDS.find(
    (b) =>
      normalizeKey(b.name) === normName ||
      Boolean(b.aliases?.some((a) => normalizeKey(a) === normName))
  );
}

export function getLocalLogoUrl(
  brandName: string,
  domain?: string,
  brandId?: string
): string | null {
  const brand = findBrandForCard(brandName, domain, brandId);
  if (!brand?.localLogo) return null;
  const rawBase =
    (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
  const base = rawBase.replace(/\/+$/, '');
  return `${base || '.'}/logos/${brand.localLogo}`;
}
