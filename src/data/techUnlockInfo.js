import { ITEMS } from './items.js?v=112';
import { BUILDINGS } from './buildings.js?v=112';
import { RECIPES } from './recipes.js?v=112';

const CAT_LABELS = {
  1: 'Cat. 1 Logistique',
  2: 'Cat. 2 Production',
  3: 'Cat. 3 Énergie',
  4: 'Cat. 4 Stockage'
};

const MACHINE_LABELS = {
  furnace: 'Fonderie',
  assembler: 'Assembleur',
  chemplant: 'Usine Chimique'
};

const BUILDING_PURPOSE = {
  miner:       'Extrait automatiquement les minerais solides (Fer, Cuivre, Charbon, Silicium...) pour alimenter tes tapis.',
  miner2:      'Foreuse intermédiaire 2× plus rapide que la MK1 pour soutenir l\'Ère 2 et les grosses lignes de fonte.',
  miner3:      'Foreuse haute puissance (4× MK1) indispensable pour alimenter les chaînes de fin de partie (Titane, Uranium).',
  pump:        'Pompe les ressources liquides (Eau H₂O et Pétrole Brut HC) directement depuis les nappes.',
  pump2:       'Pompe hydraulique 2× plus rapide que la MK1 pour soutenir la chimie de l\'hydrogène et la pétrochimie.',
  pump3:       'Pompe industrielle (4× MK1) pour alimenter massivement la liquéfaction cryogénique et le raffinage.',
  furnace:     'Fait fondre les minerais bruts en plaques (Fer, Cuivre), Acier ou Lingots de Silicium.',
  furnace2:    'Fonderie 2× plus rapide que la MK1 pour doubler le débit de plaques, d\'Acier et de Silicium sans doubler la place.',
  furnace3:    'Fonderie très haut débit (×3.5) idéale pour produire rapidement les Alliages Réfractaires et l\'Acier en masse.',
  assembler:   'Assemble plusieurs composants en produits manufacturés (Engrenages, Circuits, Châssis, Bobines...).',
  assembler2:  'Assembleur 2× plus rapide que le MK1 pour accélérer les Circuits, Châssis Orbitaux et composants avancés.',
  assembler3:  'Assembleur ultime (×3.5) pour fabriquer efficacement Conteneurs Magnétiques, Blindages et Antimatière.',
  chemplant:   'Réacteur dédié aux recettes liquides et chimiques (Hydrogène H₂, Polymères, Carburant, Fluide Cryo, Isotopes).',
  chemplant2:  'Usine Chimique 2× plus rapide que la MK1 pour soutenir la pétrochimie et la production de carburant spatial.',
  chemplant3:  'Usine Chimique ultime (×3.5) pour les chaînes intensives de Fluide Cryogénique et d\'Isotopes Lourds.',
  belt1:       'Achemine les ressources d\'une machine à l\'autre sur de longues distances sans consommer d\'électricité.',
  belt2:       'Convoyeur 2× plus rapide que le MK1 (10/s) pour éviter les goulots d\'étranglement sur les lignes principales.',
  belt3:       'Convoyeur très haut débit (16/s) capable d\'alimenter de longues rangées de machines MK3.',
  sorter1:     'Bras robotisé point-à-point (1 à 3 cases) qui transfère les ressources entre machines et tapis, même par-dessus d\'autres lignes.',
  sorter2:     'Bras de transfert 2× plus rapide (4/s) adapté aux machines MK2 et aux lignes à fort débit.',
  sorter3:     'Bras ultra-rapide (8/s) pour charger et vider les machines MK3 sans jamais les ralentir.',
  splitter:    'Divise un flux de tapis vers 2 ou 3 sorties (ou fusionne plusieurs entrées) avec direction et filtre configurables sur les 4 faces.',
  pylon:       'Relie les générateurs au réseau électrique et alimente toutes les machines dans son rayon.',
  wind:        'Produit 0.8 MW d\'électricité propre 24h/24 sans carburant ni chaleur ; son rendement varie selon le vent de chaque planète.',
  coalgen:     'Brûle du Charbon (ou du Coke Raffiné ×2.5) pour produire une puissance stable de 3.2 MW jour et nuit.',
  solar:       'Produit 2.0 MW gratuitement sans chaleur tant que le soleil brille ; à coupler avec des Accumulateurs pour la nuit.',
  accumulator: 'Stocke l\'excédent électrique (180 MJ) pendant la journée et le restitue automatiquement la nuit ou lors des pics.',
  geothermal:  'Capte la chaleur du sous-sol sans carburant (8 MW de base) : rendement démultiplié sur les planètes chaudes et volcaniques.',
  nuclear:     'Fournit une puissance massive (26 MW) en consommant de l\'Uranium ou des Isotopes Lourds ; forte chaleur, idéal sur mondes Cryo.',
  radiator:    'Refroidit activement les machines proches (rayon 3) pour éviter la surchauffe et les pertes de rendement.',
  silo:        'Stocke jusqu\'à 500 items en tampon local ; dès J3, peut aussi être configuré en Offre ou Demande pour les Drones Cargo.',
  orbital_hub: 'Port spatial (7.5 MW) : charge jusqu\'à 10 Cargos Orbitaux + carburant pour expédier des lots de 25 items entre planètes (temps de trajet proportionnel à la distance) ou récolter les Géantes Gazeuses.'
};

const RECIPE_PURPOSE = {
  r_gear:       'Composant mécanique de base utilisé pour construire les Assembleurs, Foreuses/Fonderies MK2, Tapis MK2, Relais Orbitaux et Châssis Orbitaux.',
  r_steel:      'Alliage structurel clé utilisé pour les bâtiments MK2/MK3, Silos, Relais Orbitaux, Cellules H₂, Châssis Orbitaux et Alliages Réfractaires.',
  r_si:         'Matériau raffiné indispensable pour fabriquer les Circuits Silicium, Panneaux Solaires et valider la Porte J2.',
  r_circuit:    'Composant électronique central requis dans presque toute l\'Ère 2 et 3 : Usines Chimiques, Relais Orbitaux, Accumulateurs, Bobines Supra et jalons J2–J6.',
  r_h2cell:     'Vecteur énergétique clé : sert à valider J2, ravitailler les Cargos Orbitaux intra-système (2 H₂ / vol), synthétiser le Carburant Chimique et le Fluide Cryogénique.',
  r_cargo_ship: 'Vaisseau de fret à charger dans tes Relais Orbitaux (jusqu\'à 10 cargos par relais). Chaque cargo transporte un lot de 25 items par trajet.',
  r_poly:       'Plastique industriel requis pour la Porte J3, les Usines Chimiques MK2, les Châssis Orbitaux, les Blindages Thermiques et le matériel MK3.',
  r_fuel:       'Carburant spatial requis pour la Porte J4 (accès Galaxie), la colonisation des systèmes lointains et les Sondes Spatiales.',
  r_frame:      'Ossature spatiale utilisée pour valider J4, coloniser les planètes lointaines, construire les Blindages Thermiques, Conteneurs Magnétiques et Réacteurs Nucléaires.',
  r_alloy:      'Métal haute température (à base de Titane) nécessaire pour J5A, les Blindages Thermiques, les Isotopes Lourds et les Centrales Géothermiques / Nucléaires.',
  r_shield:     'Protection thermique extrême requise pour valider J6A, assembler les Conteneurs Magnétiques et coloniser les mondes du Seuil.',
  r_cryo:       'Réfrigérant extrême requis pour J5B, la fabrication des Bobines Supraconductrices, des Isotopes Lourds et des Usines Chimiques MK3.',
  r_supra:      'Aimant supraconducteur requis pour J6B, les Conteneurs Magnétiques, le Confinement d\'Antimatière et les Réacteurs Nucléaires.',
  r_magcon:     'Enceinte magnétique combinant les branches Volcanique et Cryogénique ; indispensable pour J7 et pour confiner l\'Antimatière.',
  r_isotope:    'Combustible nucléaire concentré (à base d\'Uranium) requis pour J7, la synthèse d\'Antimatière et les Réacteurs Nucléaires.',
  r_antimatter: 'Ressource ultime du jeu : valide la Porte 8 (Cœur de l\'Univers) puis alimente les Recherches Infinies post-victoire.',
  r_quartz:     'Verre optique pur (branche optionnelle Optique) qui sert à fabriquer les Lentilles Optiques.',
  r_lens:       'Composant optique (branche Optique) utilisé pour débloquer les Prismes Laser et améliorer les Panneaux Solaires.',
  r_laser:      'Objet optique avancé (branche Optique) qui valide le jalon OPT-3 (portée Pylônes +4, câbles néon, Sorters +15 %).',
  r_coke:       'Combustible compressé utilisable directement dans les Centrales à Charbon (brûle 2,5× plus longtemps) et pour le Graphène / Diamant.',
  r_graphene:   'Feuille conductrice (branche Carbo) utilisée pour débloquer les Diamants Industriels et réduire la chaleur des machines.',
  r_diamond:    'Gemme industrielle de prestige (branche Carbo) stockable au Hub et associée aux Forets Diamantés (+35 % extraction).',
  r_motor:      'Actionneur mécanique (branche Robotique) nécessaire pour débloquer les Batteries Lithium et l\'essaim de drones.',
  r_battery:    'Cellule énergétique pour drones (branche Robotique) requise pour fabriquer les Cœurs IA.',
  r_aicore:     'Processeur logistique avancé (branche Robotique) couronnant le bonus d\'essaim de drones et de vitesse des tapis.',
  r_lube:       'Fluide anti-friction (branche Surcharge) utilisé pour fabriquer les Catalyseurs Acides et les Modules Overclock.',
  r_catalyst:   'Réactif chimique permettant la Fonte Catalysée (+50 % plaques par minerai) et la fabrication des Modules Overclock.',
  r_fe_cat:     'Recette alternative en Fonderie qui produit 3 Plaques de Fer avec seulement 2 minerais (+50 % rendement par gisement).',
  r_cu_cat:     'Recette alternative en Fonderie qui produit 3 Plaques de Cuivre avec seulement 2 minerais (+50 % rendement par gisement).',
  r_overclock:  'Module de surrégime (branche Surcharge) qui valide le bonus +30 % vitesse de production sur toutes les machines.',
  r_filter:     'Filtre écologique requis pour les Échangeurs Thermiques, les Condensateurs et la synthèse d\'Eau Atmosphérique.',
  r_exchanger:  'Composant thermique (branche Écologie) requis pour débloquer les Condensateurs Atmosphériques.',
  r_condenser:  'Appareil écologique avancé couronnant la branche Écologie.',
  r_h2o_atm:    'Produit 4 Eau (H₂O) à partir d\'1 Filtre Carbone dans une Usine Chimique — pratique sur les planètes sèches sans nappes d\'eau !',
  r_probe:      'Objet spatial de collection (branche Cosmos) requis pour fabriquer les Télescopes Orbitaux et alimenter le compteur Prestige.',
  r_telescope:  'Instrument d\'observation lointaine (branche Cosmos) requis pour le défi ultime des Singularités de Poche.',
  r_singularity:'Objet cosmique ultime (post-J8) qui valide le défi final et accorde +25 % de vitesse globale sur toute l\'usine.'
};

const TECH_EXTRA_UNLOCKS = {
  s1_1: [
    {
      title: 'Extraction & Fonte de base',
      kind: 'Mécanique',
      summary: 'Démarrage complet de ton usine : récolte à la main ou avec Foreuses/Pompes MK1, fonte en Fonderie MK1, convoyage Tapis/Sorter MK1 et alimentation par Pylônes.'
    }
  ],
  j1: [
    {
      title: 'Accès Ère 2 (Silicium & Chimie)',
      kind: 'Jalon',
      summary: 'Ouvre les technologies de l\'Ère 2 : raffinage du Silicium, Circuits, logistique MK2, Radiateurs, Usine Chimique et Énergie Solaire.'
    }
  ],
  j2: [
    {
      title: 'Carte du Système Solaire [M]',
      kind: 'Carte',
      summary: 'Débloque la vue spatiale [M] de ton système natal pour explorer et coloniser une planète aride riche en Pétrole Brut (HC).'
    }
  ],
  s3_2: [
    {
      title: 'Infrastructure Rail',
      kind: 'Jalon',
      summary: 'Étape d\'ingénierie logistique requise pour valider la Porte 3 (Pétrochimie & Drones Cargo) qui débloque les Silos Offre/Demande.'
    }
  ],
  s3_3: [
    {
      title: 'Seuil Surchauffe +10 °C',
      kind: 'Bonus',
      summary: 'Augmente de +10 °C la température maximale tolérée par toutes tes machines avant qu\'elles ne perdent en efficacité.'
    }
  ],
  j3: [
    {
      title: 'Silos Offre / Demande (Drones Cargo)',
      kind: 'Mécanique',
      summary: 'Permet de configurer tes Silos en mode Offre ou Demande : tes drones transportent automatiquement les ressources entre Silos sans tapis !'
    },
    {
      title: 'Accès Carrefour Spatial (Ère 4)',
      kind: 'Jalon',
      summary: 'Ouvre les technologies spatiales : Carburant Chimique, Châssis Orbitaux et préparation à l\'exploration de la Galaxie.'
    }
  ],
  s4_3: [
    {
      title: 'Survie Thermique',
      kind: 'Jalon',
      summary: 'Prérequis technologique indispensable pour valider la Porte 4 (Carrefour Galactique) et coloniser les mondes extrêmes (Volcanique / Cryo).'
    }
  ],
  j4: [
    {
      title: 'Carte de la Galaxie [M]',
      kind: 'Carte',
      summary: 'Débloque la vue Galactique dans la carte [M] pour voyager vers d\'autres systèmes stellaires et coloniser des mondes Volcaniques (Titane) et Cryogéniques (Uranium).'
    },
    {
      title: 'Transferts Interstellaires',
      kind: 'Mécanique',
      summary: 'Étend automatiquement la portée de tous tes Relais Orbitaux : ils peuvent désormais échanger des ressources d\'un système stellaire à un autre.'
    }
  ],
  s5a_1: [
    {
      title: 'Éléments Al, Ti, Li',
      kind: 'Élément',
      summary: 'Enregistre l\'Aluminium (Al), le Titane (Ti) et le Lithium (Li) dans ton Tableau Périodique.'
    }
  ],
  s5a_2: [
    {
      title: 'Refroidissement +25 %',
      kind: 'Bonus',
      summary: 'Augmente de +25 % la puissance de refroidissement de tous tes Radiateurs Passifs sur toutes les planètes.'
    }
  ],
  j5a: [
    {
      title: 'Accès Branche 6A (Volcanique II)',
      kind: 'Jalon',
      summary: 'Ouvre les Blindages Thermiques (6A.1) et les Essaims Logistiques (+4 Drones) menant aux machines MK3.'
    }
  ],
  s6a_1: [
    {
      title: 'Éléments W, Cr',
      kind: 'Élément',
      summary: 'Enregistre le Tungstène (W) et le Chrome (Cr) dans ton Tableau Périodique.'
    }
  ],
  s6a_2: [
    {
      title: '+4 Drones · Vitesse Drones +25 %',
      kind: 'Bonus',
      summary: 'Ajoute immédiatement 4 drones supplémentaires sur chaque planète colonisée et accélère tous tes drones de chantier et cargo de +25 %.'
    }
  ],
  j6a: [
    {
      title: 'Clé Volcanique',
      kind: 'Jalon',
      summary: 'Moitié haute de la convergence finale : combinée à la Clé Cryogénique (J6B), elle ouvre le Conteneur Magnétique (7.1) et les Isotopes Lourds (7.2).'
    }
  ],
  s5b_1: [
    {
      title: 'Éléments N, He',
      kind: 'Élément',
      summary: 'Enregistre l\'Azote (N) et l\'Hélium (He) dans ton Tableau Périodique.'
    }
  ],
  s5b_2: [
    {
      title: 'Éléments F, Cl & Prérequis 5B',
      kind: 'Élément',
      summary: 'Débloque le Fluor (F) et le Chlore (Cl) dans le Tableau Périodique et valide le prérequis chimique pour la Porte 5B (Cryogénique I).'
    }
  ],
  j5b: [
    {
      title: 'Cryochimie Avancée & Branche 6B',
      kind: 'Jalon',
      summary: 'Ouvre la voie vers le Réacteur Nucléaire 24 MW (6B.1) et les Bobines Supraconductrices (6B.2) menant aux Assembleurs/Chimiques MK3.'
    }
  ],
  s6b_1: [
    {
      title: 'Puissance Centrales +25 %',
      kind: 'Bonus',
      summary: 'Augmente de +25 % la production électrique de toutes tes centrales (Charbon, Éolien, Solaire, Géothermie et Nucléaire).'
    }
  ],
  j6b: [
    {
      title: 'Clé Cryogénique',
      kind: 'Jalon',
      summary: 'Moitié basse de la convergence finale : combinée à la Clé Volcanique (J6A), elle ouvre l\'accès au Conteneur Magnétique (7.1) et aux Isotopes Lourds (7.2).'
    }
  ],
  s7_2: [
    {
      title: 'Élément Plutonium (Pu)',
      kind: 'Élément',
      summary: 'Enregistre le Plutonium (Pu) dans ton Tableau Périodique.'
    }
  ],
  j7: [
    {
      title: 'Carte de l\'Univers & Scan Infini [M]',
      kind: 'Carte',
      summary: 'Débloque la vue intergalactique dans [M], l\'accès aux galaxies voisines, aux mondes du Seuil et la possibilité de scanner de nouvelles galaxies à l\'infini.'
    }
  ],
  s7_3: [
    {
      title: 'Réseau de Hubs Interconnectés',
      kind: 'Mécanique',
      summary: 'Relie quantiquement les Hubs de toutes tes planètes colonisées : leurs stocks comptent directement ensemble pour les jalons, améliorations et colonisations sans avoir à tout rapatrier sur ta planète mère !'
    }
  ],
  j8: [
    {
      title: 'Conservation Quantique (0 % épuisement)',
      kind: 'Bonus',
      summary: 'Tes gisements de minerais et liquides ne s\'épuisent plus jamais (0 % de consommation au minage) sur toutes les planètes !'
    },
    {
      title: 'Victoire & Recherches Infinies',
      kind: 'Mécanique',
      summary: 'Active le Portail vers le Cœur de l\'Univers et débloque les 3 Recherches Infinies à l\'Antimatière dans l\'onglet Améliorations.'
    }
  ],
  opt_opt_2: [
    {
      title: 'Panneaux Solaires +50 %',
      kind: 'Bonus',
      summary: 'Augmente de +50 % la puissance électrique générée par tous tes Panneaux Solaires de jour.'
    }
  ],
  opt_opt_3: [
    {
      title: 'Pylônes +4 · Réseau Néon · Sorters +15 %',
      kind: 'Bonus',
      summary: 'Allonge la portée de connexion/alimentation de tes Pylônes (+4 cases), illumine tes câbles en néon cyan, accélère tous les Sorters de +15 % et débloque le Néon (Ne).'
    }
  ],
  opt_carb_1: [
    {
      title: 'Coke utilisable en Centrale (×2.5)',
      kind: 'Mécanique',
      summary: 'Les Centrales à Charbon acceptent désormais le Coke Raffiné, qui brûle 2,5× plus longtemps que le charbon brut pour moins de congestion sur tes tapis.'
    }
  ],
  opt_carb_2: [
    {
      title: 'Chaleur machines -15 %',
      kind: 'Bonus',
      summary: 'Réduit durablement de 15 % la chaleur dégagée par toutes les machines sur l\'ensemble de tes planètes.'
    }
  ],
  opt_carb_3: [
    {
      title: 'Foreuses +35 % · Élément Pt',
      kind: 'Bonus',
      summary: 'Accélère définitivement toutes tes Foreuses et Pompes de +35 %, ajoute un éclat diamanté et débloque le Platine (Pt) au Tableau Périodique.'
    }
  ],
  opt_bot_1: [
    {
      title: '+4 Drones de chantier',
      kind: 'Bonus',
      summary: 'Déploie 4 drones supplémentaires sur chaque planète colonisée pour construire et livrer beaucoup plus vite.'
    }
  ],
  opt_bot_2: [
    {
      title: 'Drones +40 % + Turbo · Élément Li',
      kind: 'Bonus',
      summary: 'Augmente la vitesse de vol des drones de +40 %, double la capacité cargo des drones (5 → 10 items par trajet), ajoute une traînée cyan et révèle le Lithium (Li).'
    }
  ],
  opt_bot_3: [
    {
      title: '+4 Drones · Tapis +15 %',
      kind: 'Bonus',
      summary: 'Ajoute 4 drones supplémentaires par planète et accélère de +15 % tous tes Tapis, Ponts et Relais Orbitaux.'
    }
  ],
  opt_oc_1: [
    {
      title: 'Tapis & Sorters +10 %',
      kind: 'Bonus',
      summary: 'Accélère globalement tous tes convoyeurs et Sorters de +10 %.'
    }
  ],
  opt_oc_2: [
    {
      title: 'Élément Soufre (S)',
      kind: 'Élément',
      summary: 'Enregistre le Soufre (S) dans ton Tableau Périodique.'
    }
  ],
  opt_oc_3: [
    {
      title: 'Production +30 % (+25 % chaleur)',
      kind: 'Bonus',
      summary: 'Booste de +30 % la vitesse de toutes les Fonderies, Assembleurs et Usines Chimiques, au prix de +25 % de chaleur dégagée (prévois des Radiateurs !).'
    }
  ],
  opt_eco_1: [
    {
      title: 'Épuisement des gisements -10 %',
      kind: 'Bonus',
      summary: 'Réduit de 10 % la probabilité qu\'une extraction diminue la réserve d\'un gisement, prolongeant la durée de vie de toutes tes mines.'
    }
  ],
  opt_eco_2: [
    {
      title: 'Radiateurs +50 % · Rayon +1',
      kind: 'Bonus',
      summary: 'Augmente de +50 % la puissance de refroidissement des Radiateurs Passifs et étend leur zone d\'action d\'une case supplémentaire.'
    }
  ],
  s_gas_1: [
    {
      title: 'Collecteurs Orbitaux (Géantes Gazeuses)',
      kind: 'Mécanique',
      summary: 'Permet de déployer des Collecteurs sur les Géantes Gazeuses depuis la Carte Spatiale [M] : ils récoltent en continu de l\'Hydrogène (H₂) ou du Fluide Cryo, récupérable via un Relais Orbital en mode Réception.'
    }
  ],
  s_dyson_1: [
    {
      title: 'Essaim de Dyson (+6 MW / anneau)',
      kind: 'Mécanique',
      summary: 'Permet de lancer des anneaux de voiles solaires autour de ton étoile natale depuis la Carte Spatiale [M]. L\'énergie rayonnée est partagée entre les Récepteurs Dyson du système.'
    },
    {
      title: 'Récepteur Dyson (3×3 · jusqu\'à 14 MW)',
      kind: 'Bâtiment',
      summary: 'À installer sur tes planètes (cat. 3 — Énergie) et relier au réseau électrique pour capter le faisceau de l\'Essaim de Dyson de l\'étoile locale. Émet de la chaleur en charge.'
    }
  ],
  s_dyson_2: [
    {
      title: 'Puissance Dyson ×2 · Toutes les étoiles',
      kind: 'Bonus',
      summary: 'Double le rendement de tous tes Essaims de Dyson (×2 MW par anneau) et autorise leur construction autour de n\'importe quelle étoile de l\'Univers.'
    }
  ],
  opt_sci_1: [
    {
      title: 'Compteur Prestige dans le Hub',
      kind: 'Mécanique',
      summary: 'Active le suivi des objets de prestige scientifiques (Sondes, Télescopes, Diamants, Singularités) dans ton Hub.'
    }
  ],
  opt_sci_2: [
    {
      title: 'Éléments rares Ag, Au, Kr, Xe',
      kind: 'Élément',
      summary: 'Révèle 4 éléments rares dans ton Tableau Périodique : Argent (Ag), Or (Au), Krypton (Kr) et Xénon (Xe).'
    }
  ],
  opt_sci_3: [
    {
      title: 'Bonus cosmique +25 % · Élément Ω',
      kind: 'Bonus',
      summary: 'Révèle l\'élément ultime Oméga (Ω) et augmente de +25 % la vitesse de toutes les machines, foreuses et convoyeurs de ton empire.'
    }
  ]
};

function formatBuildingMeta(b) {
  const parts = [];
  if (b.cat && CAT_LABELS[b.cat]) parts.push(CAT_LABELS[b.cat]);
  if (b.size) parts.push(`${b.size}×${b.size}`);
  if (b.mineRate) parts.push(`${b.mineRate}/s`);
  else if (b.family === 'belt') parts.push(`${+(b.speed / 0.34).toFixed(1)}/s`);
  else if (b.family === 'sorter') parts.push(`${+(1 / b.rate).toFixed(1)}/s`);
  else if (b.speedMult && b.speedMult !== 1) parts.push(`×${b.speedMult}`);
  if (b.genMW) parts.push(`+${b.genMW} MW`);
  else if (b.powerMW) parts.push(`-${b.powerMW} MW`);
  if (b.maxMJ) parts.push(`${b.maxMJ} MJ`);
  if (b.capacity) parts.push(`Cap. ${b.capacity}`);
  if (b.maxCargos) parts.push(`Max ${b.maxCargos} cargos · lot ${b.batchSize || 25}`);
  else if (b.transferRate) parts.push(`${b.transferRate}/s`);
  if (b.coolPower) parts.push(`-${b.coolPower} °C (r=${b.coolR})`);
  return parts.join(' · ');
}

function formatRecipeMeta(r) {
  const m = MACHINE_LABELS[r.machine] || r.machine;
  const ins = Object.entries(r.in || {}).map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`).join(' + ');
  const outs = Object.entries(r.out || {}).map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`).join(' + ');
  return `${m} · ${ins} → ${outs} (${r.time}s)`;
}

/**
 * Returns detailed, structured unlock cards for every item unlocked by a tech node.
 */
export function getTechUnlockEntries(tech) {
  if (!tech) return [];
  const entries = [];

  const buildingIds = tech.id === 's1_1'
    ? ['miner', 'pump', 'furnace', 'belt1', 'sorter1', 'pylon']
    : (tech.unlockBuildings || []);

  for (const bid of buildingIds) {
    const b = BUILDINGS[bid];
    if (!b) continue;
    entries.push({
      title: b.name,
      kind: 'Bâtiment',
      meta: formatBuildingMeta(b),
      summary: BUILDING_PURPOSE[bid] || 'Nouveau bâtiment constructible dans la barre du bas.'
    });
  }

  if (tech.unlockRecipes) {
    for (const rid of tech.unlockRecipes) {
      const r = RECIPES[rid];
      if (!r) continue;
      entries.push({
        title: r.name,
        kind: 'Recette',
        meta: formatRecipeMeta(r),
        summary: RECIPE_PURPOSE[rid] || 'Nouvelle recette disponible dans tes machines de production.'
      });
    }
  }

  if (TECH_EXTRA_UNLOCKS[tech.id]) {
    for (const ex of TECH_EXTRA_UNLOCKS[tech.id]) {
      entries.push({
        title: ex.title,
        kind: ex.kind || 'Bonus',
        meta: ex.meta || '',
        summary: ex.summary
      });
    }
  }

  // Fallback safeguard if a future node is added without entries
  if (entries.length === 0 && Array.isArray(tech.unlocks)) {
    for (const u of tech.unlocks) {
      entries.push({
        title: u,
        kind: 'Débloque',
        meta: '',
        summary: tech.desc || ''
      });
    }
  }

  return entries;
}
