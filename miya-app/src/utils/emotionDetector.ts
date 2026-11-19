/**
 * emotionDetector.ts
 * Intelligent, Context-Aware Emotion & Intent Recognition for Friday AI
 * Supports English, Hindi, Marathi, Hinglish, and Marathlish.
 * Maps conversation semantics to Friday's 8 core moods & character actions.
 */

import type { MoodType } from '../types';

export interface SmartReaction {
  mood: MoodType;
  action: 'wave' | 'smile' | 'laugh' | 'headTilt' | 'thinking' | 'greeting' | 'idle' | 'empathy' | 'shy';
  confidence: number;
}

// ── 1. COMPLIMENTS & PRAISE (Triggers Shy / Blushing reaction) ──────────────
const COMPLIMENT_PATTERNS: RegExp[] = [
  /\b(?:beautiful|pretty|cute|gorgeous|sweet|adorable|stunning|hot|sexy|charming|lovely|attractive)\b/i,
  /\b(?:sundar|khubsurat|khoobsurat|shona|pyaari|pyari|acchi|smart|sweetheart)\b/i,
  /\b(?:सुंदर|खूबसूरत|प्यारी|क्यूट|छान|मस्त|देखणी|गोड)\b/i,
  /(?:kitni|bahut|so|too|very|ekdum|kitna)\s*(?:cute|sundar|pretty|sweet|acchi|sweetheart)/i,
  /(?:look|looks|looking|lag rahi|distes|distey)\s*(?:cute|sundar|pretty|nice|khubsurat|mast|chaan)/i,
  /\b(?:love you|like you|tula aavdtes|tujhe chahta|tujhpe fida)\b/i,
  /(?:you are|tu hai|tum ho|tu aahes)\s*(?:the best|best|amazing|wonderful|sweet|my favorite)/i,
];

// ── 2. SADNESS, DISTRESS & TIREDNESS (Empathetic / Caring, STRICTLY NO SMILING) ─
const SADNESS_PATTERNS: RegExp[] = [
  /\b(?:sad|crying|cry|depressed|heartbroken|unhappy|miserable|lonely|alone|grief|sorrow)\b/i,
  /\b(?:pain|hurt|hurting|ache|sick|ill|fever|headache|vomit|bleed|hospital|doctor)\b/i,
  /\b(?:failed|fail|lost|loss|died|death|passed away|rip|broken|breakup|divorce)\b/i,
  /\b(?:tired|exhausted|stressed|stress|anxious|anxiety|scared|fear|worried|tension)\b/i,
  /\b(?:dukhi|udas|pareshan|dard|ro raha|ro rahi|rone|takleef|pareshaan|thak gaya|thak gayi)\b/i,
  /\b(?:दुखी|उदास|परेशान|दर्द|त्रास|रडतोय|रडतेय|थकलो|थकले|बीमार|आजारी|भीती)\b/i,
  /(?:man|mood|dil)\s*(?:kharab|off|thik nahi|theek nahi|kharaab|nahi lag raha)/i,
  /(?:kuch accha|kahi bara|kahi thik)\s*(?:nahi|naahi)/i,
];

// ── 3. ACHIEVEMENTS & EXCITING NEWS (Celebration & Laugh gesture) ────────────
const EXCITING_PATTERNS: RegExp[] = [
  /\b(?:won|win|winner|first prize|gold medal|champion|champions)\b/i,
  /\b(?:passed|cleared|graduated|top|topper|exam|interview)\b/i,
  /\b(?:got the job|offer letter|promoted|promotion|hired|raise|salary)\b/i,
  /\b(?:party|celebrate|celebration|birthday|anniversary|good news|big news)\b/i,
  /\b(?:yay|hurray|woohoo|congratulations|congrats|badhai|mubarak|shubhkaamna)\b/i,
  /\b(?:जीत गया|पास हो गया|नोकरी लागली|पार्टी|अभिनंदन|मस्त बातमी|खुशखबर)\b/i,
  /(?:guess what|pata hai kya|aik na|tula mahitiye ka)/i,
];

// ── 4. JOKES, HUMOR & PRANKS (Playful Wink / Smile) ────────────────────────
const HUMOR_PATTERNS: RegExp[] = [
  /\b(?:joke|jokes|funny|comedy|prank|hilarious|meme|humor)\b/i,
  /\b(?:chutkula|mazaak|masti|kidding|teasing|timepass)\b/i,
  /\b(?:haha|hahaha|hehe|lol|lmao|rofl|😂|🤣|😹)\b/i,
  /\b(?:मजाक|विनोद|मस्ती|जोक)\b/i,
  /(?:haso|hasao|hasi|hasna|laugh)\b/i,
];

// ── 5. GREETINGS (Wave gesture & Warm Smile) ────────────────────────────────
const GREETING_PATTERNS: RegExp[] = [
  /^(?:hi|hello|hey|namaste|namaskar|good morning|good afternoon|good evening|kem cho|ram ram|namaskaram)\b/i,
  /(?:hello friday|hi friday|hey friday|namaste friday|namaskar friday)/i,
  /\b(?:kaise ho|kaisi ho|kya haal|kashi aahes|kasa aahes|how are you|wassup|sup)\b/i,
  /\b(?:नमस्ते|नमस्कार|सुप्रभात|कशी आहेस|कसा आहेस|काय चाललंय)\b/i,
];

// ── 6. GOODBYES (Wave gesture) ──────────────────────────────────────────────
const GOODBYE_PATTERNS: RegExp[] = [
  /^(?:bye|goodbye|see you|alvida|good night|chalta hu|chalti hu|tata|chal yeto|chal yete)\b/i,
  /\b(?:good night|see you tomorrow|phir milte hain|bhetu nantar|shubh ratri)\b/i,
  /\b(?:शुभ रात्री|अलविदा|बाय)\b/i,
];

// ── 7. GRATITUDE (Warm Smile & Loving gesture) ──────────────────────────────
const GRATITUDE_PATTERNS: RegExp[] = [
  /\b(?:thank you|thanks|thx|appreciate|grateful|thankful)\b/i,
  /\b(?:shukriya|dhanyawad|dhanyavaad|bahut shukriya|aabhar)\b/i,
  /\b(?:धन्यवाद|शुक्रिया|आभार|खूप खूप धन्यवाद)\b/i,
];

// ── 8. QUESTIONS & INQUIRIES (Curious Thinking gesture) ─────────────────────
const QUESTION_PATTERNS: RegExp[] = [
  /\?$/,
  /^(?:what|why|how|when|where|who|which|whose|whom)\b/i,
  /^(?:kya|kyun|kyu|kaise|kaha|kahan|kab|kon|kaun)\b/i,
  /^(?:काय|का|कसं|कधी|कुठे|कोण)\b/i,
  /\b(?:explain|tell me|samjhao|batao|sang na|explain karo|bata na)\b/i,
];

// ── 9. FRUSTRATION OR ANGER (Calm & Understanding Empathetic posture) ───────
const ANGER_PATTERNS: RegExp[] = [
  /\b(?:angry|mad|furious|annoyed|annoying|irritated|hate|pissed)\b/i,
  /\b(?:gussa|naraz|chup|bakwas|pagal|dimag kharab|irritate)\b/i,
  /\b(?:राग|चिडचिड|संताप|गप्प बसा|मूर्ख)\b/i,
];

/**
 * Detect smart contextual reaction based on user intent and conversation semantics.
 */
export function detectSmartReaction(text: string): SmartReaction {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  // 1. Sadness / Distress -> Highest priority to prevent inappropriate smiling!
  for (const pattern of SADNESS_PATTERNS) {
    if (pattern.test(lower)) {
      return { mood: 'chintit', action: 'empathy', confidence: 0.95 };
    }
  }

  // 2. Achievements / Celebrations
  for (const pattern of EXCITING_PATTERNS) {
    if (pattern.test(lower)) {
      return { mood: 'utsahit', action: 'laugh', confidence: 0.92 };
    }
  }

  // 3. Compliments -> Shy / Blushing
  for (const pattern of COMPLIMENT_PATTERNS) {
    if (pattern.test(lower)) {
      return { mood: 'sharmili', action: 'shy', confidence: 0.92 };
    }
  }

  // 4. Jokes & Humor -> Playful
  for (const pattern of HUMOR_PATTERNS) {
    if (pattern.test(lower)) {
      return { mood: 'chanchal', action: 'smile', confidence: 0.9 };
    }
  }

  // 5. Gratitude -> Loving / Sweet
  for (const pattern of GRATITUDE_PATTERNS) {
    if (pattern.test(lower)) {
      return { mood: 'pyaar', action: 'smile', confidence: 0.9 };
    }
  }

  // 6. Greetings -> Wave / Cheerful
  for (const pattern of GREETING_PATTERNS) {
    if (pattern.test(lower)) {
      return { mood: 'khush', action: 'wave', confidence: 0.95 };
    }
  }

  // 7. Goodbyes -> Wave / Calm
  for (const pattern of GOODBYE_PATTERNS) {
    if (pattern.test(lower)) {
      return { mood: 'shant', action: 'wave', confidence: 0.9 };
    }
  }

  // 8. Questions -> Thinking posture
  for (const pattern of QUESTION_PATTERNS) {
    if (pattern.test(lower)) {
      return { mood: 'shant', action: 'thinking', confidence: 0.85 };
    }
  }

  // 9. Frustration / Anger -> Calm & Understanding
  for (const pattern of ANGER_PATTERNS) {
    if (pattern.test(lower)) {
      return { mood: 'chintit', action: 'empathy', confidence: 0.88 };
    }
  }

  // 10. Fallback: Base dictionary emotion detection
  const base = detectEmotion(trimmed);
  const actionMap: Record<MoodType, SmartReaction['action']> = {
    khush: 'smile',
    utsahit: 'laugh',
    pyaar: 'smile',
    sharmili: 'shy',
    chintit: 'empathy',
    shant: 'idle',
    chanchal: 'smile',
    ruthi: 'empathy',
  };

  return {
    mood: base.mood,
    action: actionMap[base.mood] || 'idle',
    confidence: base.confidence,
  };
}

/**
 * General Keyword & Sentiment Dictionary for Multilingual Conversations
 */
interface EmotionKeywords {
  mood: MoodType;
  keywords: string[];
  weight: number;
}

const EMOTION_MAP: EmotionKeywords[] = [
  {
    mood: 'khush',
    weight: 1,
    keywords: [
      'खुश', 'happy', 'खुशी', 'मजा', 'बढ़िया', 'अच्छा', 'great', 'awesome',
      'amazing', 'wonderful', 'fantastic', 'good', 'nice', 'perfect', 'yay',
      'मस्त', 'झकास', 'भारी', 'एकदम', 'वाह', 'शाबाश', 'ग्रेट', 'सही',
      'badhiya', 'mast', 'accha', 'maja', 'anand', 'आनंद',
    ],
  },
  {
    mood: 'pyaar',
    weight: 1.2,
    keywords: [
      'प्यार', 'love', 'दिल', 'heart', 'जान', 'सोना', 'sweetheart',
      'miss', 'याद', 'hug', 'kiss', 'चाहना', 'mohabbat', 'ishq', 'pyar',
      'dil', 'jaan', 'baby', 'darling', 'प्रेम', 'काळजी', 'आपुलकी',
    ],
  },
  {
    mood: 'sharmili',
    weight: 1.2,
    keywords: [
      'शर्म', 'shy', 'blush', 'embarrass', 'nervous', 'flirt', 'compliment',
      'pretty', 'gorgeous', 'सुंदर', 'खूबसूरत', 'cute', 'adorable', 'handsome',
      'छेड़', 'शरमा', 'sharmaana', 'लाज', 'लाजली', 'लाजरा',
    ],
  },
  {
    mood: 'chintit',
    weight: 1.4,
    keywords: [
      'चिंता', 'worry', 'sad', 'दुखी', 'upset', 'problem', 'issue',
      'help', 'मदद', 'tension', 'stressed', 'anxious', 'scared', 'fear',
      'डर', 'परेशान', 'थक', 'tired', 'sick', 'बीमार', 'pain', 'दर्द',
      'रो', 'cry', 'udas', 'dukhi', 'pareshan', 'alone', 'broken',
      'त्रास', 'काळजी', 'वाईट', 'भीती', 'रडतोय', 'रडतेय',
    ],
  },
  {
    mood: 'utsahit',
    weight: 1.2,
    keywords: [
      'उत्साह', 'excited', 'amazing', 'wow', 'awesome', 'incredible',
      'surprise', 'news', 'party', 'celebrate', 'जीत', 'win', 'success',
      'pass', 'result', 'congratulations', 'selected', 'promoted', 'winner',
      'अभिनंदन', 'उत्सुक', 'आनंदोत्सव',
    ],
  },
  {
    mood: 'shant',
    weight: 0.9,
    keywords: [
      'शांत', 'calm', 'peace', 'relax', 'quiet', 'meditation',
      'think', 'सोच', 'philosophy', 'life', 'ज़िंदगी', 'nature',
      'rain', 'बारिश', 'music', 'संगीत', 'sleep', 'नींद', 'rest',
      'aaraam', 'chain', 'sukoon', 'सुकून', 'विश्रांती',
    ],
  },
  {
    mood: 'chanchal',
    weight: 1.1,
    keywords: [
      'चंचल', 'play', 'game', 'fun', 'joke', 'मजाक', 'prank',
      'tease', 'छेड़', 'dare', 'challenge', 'bet', 'शर्त',
      'trick', 'hehe', 'mazaak', 'khel', 'masti', 'मस्ती', 'खोडकर',
    ],
  },
  {
    mood: 'ruthi',
    weight: 1.4,
    keywords: [
      'रूठ', 'angry', 'mad', 'गुस्सा', 'hate', 'ignore', 'leave',
      'bye', 'go away', 'stupid', 'boring', 'shut up', 'idiot',
      'gussa', 'naraz', 'annoying', 'frustrated', 'irritated',
      'राग', 'नाराज', 'रुसली',
    ],
  },
];

export function detectEmotion(text: string): { mood: MoodType; confidence: number } {
  const lower = text.toLowerCase();
  const scores: Record<MoodType, number> = {
    khush: 0,
    pyaar: 0,
    sharmili: 0,
    chintit: 0,
    utsahit: 0,
    shant: 0,
    chanchal: 0,
    ruthi: 0,
  };

  for (const entry of EMOTION_MAP) {
    for (const keyword of entry.keywords) {
      if (lower.includes(keyword.toLowerCase())) {
        scores[entry.mood] += entry.weight;
      }
    }
  }

  let maxMood: MoodType = 'shant';
  let maxScore = 0;
  let totalScore = 0;

  for (const [mood, score] of Object.entries(scores)) {
    totalScore += score;
    if (score > maxScore) {
      maxScore = score;
      maxMood = mood as MoodType;
    }
  }

  const confidence = totalScore > 0 ? maxScore / totalScore : 0;

  return {
    mood: maxScore > 0 ? maxMood : 'shant',
    confidence: Math.min(confidence, 1),
  };
}

export function detectJealousy(text: string): { isJealous: boolean; intensity: number } {
  const lower = text.toLowerCase();
  const JEALOUSY_PATTERNS = [
    /(?:usse|uski|usko|unse|unki)\s*(?:mil|baat|gaya|gayi|chat|call)/i,
    /(?:ladki|girl|friend|dost)\s*(?:se|ke|ki|ko)\s*(?:mil|baat|gaya|chat)/i,
    /(?:sakshi|priya|neha|pooja|ananya|riya|shreya|kavya|aisha|simran|nisha|divya|sneha|anjali|meera|tanya|komal|isha)/i,
    /(?:usse|uski|wo|woh)\s*(?:bahut|bohot|kitni|kya)\s*(?:sundar|khubsurat|cute|hot|sexy|acchi|pretty|beautiful)/i,
    /(?:khubsurat|sundar|beautiful|pretty|gorgeous|hot|cute|sexy)\s*(?:hai|thi|lagi|lagti|dikhti)/i,
    /(?:date|dating|going out|dinner|movie)\s*(?:pe|par|ko|with)/i,
    /(?:usse|usko)\s*(?:pasand|like|love|pyar|pyaar)/i,
    /(?:tujhse|tumse)\s*(?:jyada|zyada|better)\s/i,
  ];

  let matchCount = 0;
  for (const pattern of JEALOUSY_PATTERNS) {
    if (pattern.test(lower)) {
      matchCount++;
    }
  }

  return {
    isJealous: matchCount > 0,
    intensity: Math.min(matchCount / 2, 1),
  };
}

export function getRelationshipTier(affection: number) {
  if (affection >= 96) return { tier: 'soulmate' as const, label: 'सोलमेट 💞', color: '#FF1493' };
  if (affection >= 86) return { tier: 'loveInterest' as const, label: 'प्यार 💕', color: '#FF69B4' };
  if (affection >= 76) return { tier: 'bestFriend' as const, label: 'सबसे अच्छी दोस्त 💖', color: '#FFB6C1' };
  if (affection >= 61) return { tier: 'closeFriend' as const, label: 'करीबी दोस्त 💗', color: '#DDA0DD' };
  if (affection >= 41) return { tier: 'friend' as const, label: 'दोस्त 🤝', color: '#87CEEB' };
  if (affection >= 21) return { tier: 'acquaintance' as const, label: 'जान-पहचान 👋', color: '#98FB98' };
  return { tier: 'stranger' as const, label: 'अजनबी 🙂', color: '#C0C0C0' };
}
