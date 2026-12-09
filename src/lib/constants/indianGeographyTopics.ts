export interface IndianGeoTopicMeta {
  id: string;
  masterTopicId: number;
  order: number;
  name: string;
  nameHindi: string;
  slug: string;
  description: string;
}

export const INDIAN_GEOGRAPHY_SUBJECT_ID = "indian-geography";

export const INDIAN_GEOGRAPHY_SUBJECT = {
  _id: INDIAN_GEOGRAPHY_SUBJECT_ID,
  slug: "indian-geography",
  name: "Indian Geography",
  nameHindi: "भारत का भूगोल",
  description:
    "भारत की भौतिक विशेषताएं, जलवायु तंत्र (मानसून), अपवाह तंत्र (नदियाँ व झीलें), प्राकृतिक वनस्पति, जैव विविधता एवं ऊर्जा संसाधन।",
  order: 5,
};

export const INDIAN_GEOGRAPHY_TOPICS: IndianGeoTopicMeta[] = [
  {
    id: "indian-geo-36",
    masterTopicId: 36,
    order: 36,
    name: "India: Physical Features and Climate System (Monsoon)",
    nameHindi: "36. भारत: भौतिक विशेषताएं एवं जलवायुतंत्र (मानसून)",
    slug: "india-physical-features-climate-monsoon",
    description:
      "भारत की स्थिति, विस्तार, हिमालय, उत्तर का विशाल मैदान, प्रायद्वीपीय पठार, तटीय मैदान, द्वीपसमूह, जलवायु एवं मानसून तंत्र।",
  },
  {
    id: "indian-geo-37",
    masterTopicId: 37,
    order: 37,
    name: "India: Drainage System (Rivers)",
    nameHindi: "37. भारत: अपवाह तंत्र (नदियाँ)",
    slug: "india-drainage-system-rivers",
    description:
      "सिंधु, गंगा व ब्रह्मपुत्र नदी तंत्र, प्रायद्वीपीय नदियाँ, सहायक नदियाँ, प्रमुख झीलें, जलप्रपात एवं नदी-घाटी परियोजनाएँ।",
  },
  {
    id: "indian-geo-38",
    masterTopicId: 38,
    order: 38,
    name: "India: Natural Vegetation, Biodiversity and Energy Resources",
    nameHindi: "38. भारत: प्राकृतिक वनस्पति, जैव विविधता व ऊर्जा संसाधन",
    slug: "india-natural-vegetation-biodiversity-energy",
    description:
      "भारत के वन प्रकार, जैव विविधता हॉटस्पॉट, जैवमंडल आरक्षित क्षेत्र, राष्ट्रीय उद्यान, कोयला, पेट्रोलियम, परमाणु व नवीकरणीय ऊर्जा संसाधन।",
  },
];

export const INDIAN_GEO_TOPIC_MAP = new Map<string, IndianGeoTopicMeta>(
  INDIAN_GEOGRAPHY_TOPICS.map((t) => [t.id, t])
);

export function getIndianGeoTopicById(topicId: string): IndianGeoTopicMeta | undefined {
  if (INDIAN_GEO_TOPIC_MAP.has(topicId)) {
    return INDIAN_GEO_TOPIC_MAP.get(topicId);
  }
  if (/^(36|37|38)$/.test(topicId)) {
    return INDIAN_GEO_TOPIC_MAP.get(`indian-geo-${topicId}`);
  }
  return undefined;
}

export function isIndianGeoTopicId(topicId?: string | null): boolean {
  if (!topicId) return false;
  return Boolean(getIndianGeoTopicById(topicId)) || topicId === "indian-geo-bonus";
}
