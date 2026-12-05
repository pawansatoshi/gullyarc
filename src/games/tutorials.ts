import type { GameId } from "./core";

export interface Step {
  title: string;
  text: string;
}
export interface Tutorial {
  background: string;
  steps: Step[];
  tips: string[];
  mistakes: string[];
}

/** English is complete. Hindi covers every game; other languages fall back to English and are labeled as such. */
export const TUTORIALS_EN: Record<GameId, Tutorial> = {
  kanche: {
    background: "Kanche (kancha, goli, gutti) is played on dusty lanes across India: flick a shooter marble and knock the marbles out of a drawn circle. Rules differ by region.",
    steps: [
      { title: "Aim", text: "Touch anywhere on the arena and pull back. The shooter flies the opposite way. Keyboard: arrows aim, plus and minus change power." },
      { title: "Release", text: "Let go to shoot. A longer pull means a stronger shot." },
      { title: "Score", text: "Each marble that leaves the dashed ring scores 10. Touching a marble scores 2. Stopping inside the inner circle after a knock-out adds 5." },
      { title: "Five shots", text: "You get five shots. The highest total wins." },
    ],
    tips: ["Hit the edge of a marble to send it sideways out of the ring.", "A medium shot that stops near the centre earns the precision bonus."],
    mistakes: ["Pulling too short: the shot barely moves.", "Always shooting at full power."],
  },
  "gilli-danda": {
    background: "Gilli Danda is a street game where a small wooden gilli is struck with a long stick, the danda, and sent as far as possible.",
    steps: [
      { title: "Set power and angle", text: "Use the sliders. Around 45 degrees carries farthest; the wind flag shows how the wind will push the gilli." },
      { title: "Time the strike", text: "A cursor sweeps the meter. Press STRIKE when it is in the green centre. A perfect timing adds 20 points." },
      { title: "Hit the star", text: "Land the gilli inside the glowing zone around the star for 40 bonus points." },
      { title: "Five rounds", text: "Distance scores 10 points per metre. Five rounds make one game." },
    ],
    tips: ["Wait for the cursor to come back to the centre.", "Check the wind before choosing power."],
    mistakes: ["Striking outside the green: the gilli drops at your feet.", "Full power with a low angle."],
  },
  pitthu: {
    background: "Pitthu (Lagori, Seven Stones) stacks seven flat stones. A team throws a ball to knock them down, then must rebuild the stack while the other team tries to tag them with the ball.",
    steps: [
      { title: "Aim and throw", text: "Set the aim and power sliders so the ball reaches the stack at about six metres, then throw. You have three throws per round." },
      { title: "Knock the stack", text: "A centred, well-timed throw knocks down more stones." },
      { title: "Rebuild fast", text: "Tap the knocked stones in order, 1, 2, 3, before the defender's ball (the bar at the bottom) reaches the end." },
      { title: "Shout Lagori", text: "Rebuild in time for 30 points plus a speed bonus." },
    ],
    tips: ["Around 55 to 60 percent power reaches the stack.", "Tap stones in number order without stopping."],
    mistakes: ["Throwing too hard: the ball flies over.", "Tapping stones out of order."],
  },
  lattu: {
    background: "Lattu is a wooden spinning top launched by winding a string around it and pulling sharply. The winner is whoever's top spins longest.",
    steps: [
      { title: "Pull", text: "Set the pull strength and tilt with the sliders. A strong pull makes a faster spin." },
      { title: "Release at the right moment", text: "Press RELEASE when the cursor is in the green centre for the best launch." },
      { title: "Keep it balanced", text: "While the top spins it wobbles. Tap LEFT or RIGHT (or the arrow keys, or the left and right halves of the picture) to push it back upright." },
      { title: "Three tops", text: "Longer spins and a steadier top score more. You launch three tops." },
    ],
    tips: ["Small, early taps work better than big late ones.", "Start with the tilt near zero."],
    mistakes: ["Tapping too often: taps closer than 0.1 second are ignored.", "Releasing outside the green."],
  },
  stapu: {
    background: "Stapu (Hopscotch) is played on numbered boxes drawn on the ground. You throw a marker into a box, hop through the others on one foot, and pick the marker up.",
    steps: [
      { title: "Throw", text: "Set aim and power so the marker lands inside the glowing box for your level, not on a line." },
      { title: "Hop on the beat", text: "Tap HOP in time with the ring that shrinks on the right. Six hops per level." },
      { title: "Lives", text: "A missed box or a late hop costs a life. You have three lives." },
      { title: "Six levels", text: "Clear box 1 to 6. Each clear level scores 100 plus a rhythm bonus." },
    ],
    tips: ["Each box is about 15 power points wide.", "Tap exactly when the ring is smallest."],
    mistakes: ["Landing on a chalk line.", "Tapping before the ring starts to shrink."],
  },
  kabaddi: {
    background: "Kabaddi is a team contact sport. A raider crosses into the other half, tags defenders and returns holding one breath. This is a simplified 2D version.",
    steps: [
      { title: "Move", text: "Drag on the court (or use arrow keys / WASD) to run. Cross the middle line into the other half." },
      { title: "Tag", text: "Press TAG when you are close to a defender to put them out. Three tags make a super raid." },
      { title: "Get back", text: "Return across the middle line before the 30 second raid timer ends and before defenders pin you." },
      { title: "Defend", text: "In Practice you can also defend: steer the captain and press GRAB to help tackle a computer raider." },
    ],
    tips: ["Tag one defender and return: it is safer than chasing three.", "Defenders hunt you in their half. Retreat early."],
    mistakes: ["Standing still near several defenders.", "Running out of time inside their half."],
  },
};

export const TUTORIALS_HI: Record<GameId, Tutorial> = {
  kanche: {
    background: "कंचे पूरे भारत की गलियों में खेला जाता है: शूटर कंचे को उँगली से मारकर घेरे से दूसरे कंचे बाहर निकालिए। नियम इलाके के हिसाब से बदलते हैं।",
    steps: [
      { title: "निशाना", text: "मैदान पर कहीं भी छूकर पीछे खींचिए। शूटर उल्टी दिशा में जाएगा।" },
      { title: "छोड़िए", text: "उँगली हटाते ही शॉट लगेगा। जितना ज़्यादा खींचेंगे, शॉट उतना तेज़।" },
      { title: "स्कोर", text: "घेरे से बाहर हर कंचे के 10 अंक। किसी कंचे को छूने पर 2 अंक। बीच के छोटे घेरे में रुकने पर 5 अंक।" },
      { title: "पाँच शॉट", text: "आपके पास पाँच शॉट हैं। सबसे ज़्यादा अंक जीतते हैं।" },
    ],
    tips: ["कंचे के किनारे पर मारिए ताकि वह बगल से बाहर जाए।"],
    mistakes: ["बहुत कम खींचना।"],
  },
  "gilli-danda": {
    background: "गिल्ली डंडा में छोटी लकड़ी की गिल्ली को डंडे से मारकर दूर भेजा जाता है।",
    steps: [
      { title: "ताक़त और कोण", text: "स्लाइडर से सेट कीजिए। लगभग 45 डिग्री पर गिल्ली सबसे दूर जाती है।" },
      { title: "सही समय पर मारिए", text: "जब निशान हरे हिस्से में हो तब STRIKE दबाइए।" },
      { title: "सितारे पर उतारिए", text: "चमकते घेरे में गिल्ली गिराने पर 40 बोनस अंक।" },
      { title: "पाँच राउंड", text: "हर मीटर के 10 अंक। पाँच राउंड का एक खेल।" },
    ],
    tips: ["हवा का झंडा देखकर ताक़त चुनिए।"],
    mistakes: ["हरे हिस्से के बाहर मारना।"],
  },
  pitthu: {
    background: "पिट्ठू (लगोरी) में सात चपटे पत्थर रखे जाते हैं। गेंद से उन्हें गिराकर फिर बनाना होता है, जबकि विरोधी गेंद से छूने की कोशिश करते हैं।",
    steps: [
      { title: "निशाना और फेंक", text: "सही कोण और ताक़त चुनकर गेंद फेंकिए। हर राउंड में तीन फेंक।" },
      { title: "पत्थर गिराइए", text: "सीधा निशाना ज़्यादा पत्थर गिराता है।" },
      { title: "जल्दी बनाइए", text: "गिरे पत्थरों को 1, 2, 3 क्रम में छूकर जल्दी खड़ा कीजिए।" },
      { title: "लगोरी!", text: "समय पर बना लिया तो 30 अंक और स्पीड बोनस।" },
    ],
    tips: ["लगभग 55 से 60 प्रतिशत ताक़त पर गेंद ढेर तक पहुँचती है।"],
    mistakes: ["पत्थर क्रम से न छूना।"],
  },
  lattu: {
    background: "लट्टू लकड़ी का घूमने वाला खिलौना है। डोरी लपेटकर खींचने पर वह घूमता है। जिसका लट्टू देर तक घूमे वही जीतता है।",
    steps: [
      { title: "खींचिए", text: "स्लाइडर से खिंचाव और झुकाव चुनिए।" },
      { title: "सही पल पर छोड़िए", text: "निशान हरे हिस्से में हो तब RELEASE दबाइए।" },
      { title: "संतुलन", text: "लट्टू डगमगाए तो LEFT या RIGHT दबाकर सीधा कीजिए।" },
      { title: "तीन लट्टू", text: "ज़्यादा देर और सधा हुआ घूमना ज़्यादा अंक देता है।" },
    ],
    tips: ["छोटे और जल्दी के टैप बेहतर हैं।"],
    mistakes: ["हरे हिस्से के बाहर छोड़ना।"],
  },
  stapu: {
    background: "स्टापू (इक्कड़-दुक्कड़) में ज़मीन पर बने नंबर वाले खानों में गोटी फेंककर एक पैर पर कूदते हुए जाना होता है।",
    steps: [
      { title: "फेंकिए", text: "गोटी अपने स्तर वाले चमकते खाने में गिरनी चाहिए, रेखा पर नहीं।" },
      { title: "ताल पर कूदिए", text: "घटते गोले के साथ ताल मिलाकर HOP दबाइए। हर स्तर पर छह कूद।" },
      { title: "जीवन", text: "खाना चूकने या देर से कूदने पर एक जीवन जाता है। तीन जीवन मिलते हैं।" },
      { title: "छह स्तर", text: "हर पूरे स्तर के 100 अंक और ताल का बोनस।" },
    ],
    tips: ["गोला सबसे छोटा हो तब दबाइए।"],
    mistakes: ["गोटी रेखा पर गिरना।"],
  },
  kabaddi: {
    background: "कबड्डी में रेडर विरोधी पाले में जाकर खिलाड़ियों को छूकर लौटता है। यह उसका सरल 2D रूप है।",
    steps: [
      { title: "चलिए", text: "कोर्ट पर उँगली घसीटकर दौड़िए और बीच की रेखा पार कीजिए।" },
      { title: "छूइए", text: "डिफ़ेंडर के पास पहुँचकर TAG दबाइए।" },
      { title: "लौटिए", text: "30 सेकंड के भीतर और पकड़े जाने से पहले अपने पाले में लौटिए।" },
      { title: "बचाव", text: "प्रैक्टिस में आप कप्तान बनकर कंप्यूटर रेडर को पकड़ने में मदद कर सकते हैं।" },
    ],
    tips: ["एक खिलाड़ी को छूकर तुरंत लौटना सुरक्षित है।"],
    mistakes: ["कई डिफ़ेंडरों के पास रुके रहना।"],
  },
};
