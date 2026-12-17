/** Words for the "under the hood" pages. English and Hinglish must have the same keys (the type enforces it). Numbers
 * and finding names go in {slots}, never into the translated text. */
export const labEn = {
  lab: {
    title: "Under the hood",
  },
  limits: {
    title: "What CardioSense won't do",
    intro: "Knowing a tool's limits is part of using it well. These are ours, and why.",
    why: "Why",
    items: {
      alarm: {
        title: "No \"heart attack right now\" alarm",
        body: "If you have chest pain, breathlessness, sweating or fainting, call 112. Don't wait for an app.",
        why: "Our models were not trained to spot a heart attack as it happens. On angiography-confirmed cases from a Chinese hospital they ranked STEMI only moderately (AUC {stemi}) and NSTEMI poorly ({nstemi}): not good enough to trust in an emergency.",
      },
      diagnosis: {
        title: "No diagnosis",
        body: "A reading says what an ECG shows and how sure the models are. A diagnosis also needs your history, an examination and often other tests, so it comes from a doctor.",
        why: "This is a research demonstration, not a medical device. It has not been approved by any regulator.",
      },
      treatment: {
        title: "No treatment or medicine advice",
        body: "It never tells you to start, stop or change a medicine, or what dose to take.",
        why: "Treatment depends on far more than one recording. The guide refuses these questions, and the habits page gives general, cited guidance only.",
      },
      keeping: {
        title: "It doesn't keep your ECG unless you ask",
        body: "An uploaded file is read in memory and forgotten. Saved readings stay on your own device.",
        why: "Heart recordings are health data. Nothing leaves your device for storage unless you choose to sync it.",
      },
      children: {
        title: "Not for children's ECGs",
        body: "Children's ECGs look different from adults', and the usual ranges here are for adults.",
        why: "Only {kids} of the {total} training ECGs are from people under 18.",
      },
      paced: {
        title: "Not reliable on paced ECGs",
        body: "It can recognise a working pacemaker, but its other findings are not reliable when a pacemaker drives the heart.",
        why: "Paced beats change the whole shape of the trace, and too few paced ECGs were in the training data to read them well.",
      },
      population: {
        title: "Tested on some populations, not all",
        body: "The models learned from German recordings (1984-2001, one device maker). They were checked without retraining on hospitals in the US and China, where they held up, and on Brazil, where the yes/no calls were too cautious. Indian ECGs are not yet tested.",
        why: "A model can behave differently on people and machines it hasn't seen. The evidence page shows each test and its numbers.",
      },
      photos: {
        title: "Photos of paper ECGs: not yet",
        body: "Reading photos and scans of printouts is being built and tested. Until it passes its checks, the reader takes recording files only.",
        why: "A photo loses detail, and a poor photo can change a reading. We measure how much before we let it read yours.",
      },
    },
    evidence: "See the evidence",
  },
};

export const labHinglish: typeof labEn = {
  lab: {
    title: "Andar ki baat",
  },
  limits: {
    title: "CardioSense kya nahi karega",
    intro: "Kisi tool ki limits jaanna use sahi istemaal karne ka hissa hai. Yeh hamari limits hain, aur kyun.",
    why: "Kyun",
    items: {
      alarm: {
        title: "\"Abhi heart attack\" ka koi alarm nahi",
        body: "Agar seene mein dard, saans phoolna, pasina ya behoshi ho, to 112 par call karein. App ka intezaar na karein.",
        why: "Hamare models heart attack ko hote hue pakadne ke liye train nahi hue. Ek Chinese hospital ke angiography se confirm cases par unhone STEMI ko sirf theek-thaak (AUC {stemi}) aur NSTEMI ko kamzor ({nstemi}) pehchana: emergency mein bharose layak nahi.",
      },
      diagnosis: {
        title: "Koi diagnosis nahi",
        body: "Reading batati hai ki ECG mein kya dikhta hai aur models kitne pakke hain. Diagnosis ke liye aapki history, jaanch aur aksar doosre tests bhi chahiye, isliye woh doctor se aata hai.",
        why: "Yeh ek research demonstration hai, medical device nahi. Kisi regulator ne ise approve nahi kiya.",
      },
      treatment: {
        title: "Ilaaj ya dawai ki koi salah nahi",
        body: "Yeh kabhi nahi kahega ki koi dawai shuru karein, band karein ya badlein, ya kitni dose lein.",
        why: "Ilaaj ek recording se kahin zyada baaton par nirbhar karta hai. Guide aise sawaal mana kar deta hai, aur habits page sirf aam, cited salah deta hai.",
      },
      keeping: {
        title: "Aapke kahe bina aapka ECG nahi rakhta",
        body: "Upload ki hui file memory mein padhi jaati hai aur bhula di jaati hai. Saved readings aapke apne device par rehti hain.",
        why: "Dil ki recordings health data hain. Jab tak aap sync na chunein, kuch bhi store hone ke liye aapke device se bahar nahi jaata.",
      },
      children: {
        title: "Bachchon ke ECG ke liye nahi",
        body: "Bachchon ke ECG adults se alag dikhte hain, aur yahan ki normal ranges adults ki hain.",
        why: "{total} training ECG mein se sirf {kids} 18 saal se kam umar ke logon ke hain.",
      },
      paced: {
        title: "Pacemaker wale ECG par bharosemand nahi",
        body: "Yeh chalta hua pacemaker pehchan sakta hai, par jab pacemaker dil chala raha ho to baaki findings bharosemand nahi.",
        why: "Paced beats trace ki poori shape badal deti hain, aur training data mein itne paced ECG nahi the ki unhe achhe se padha ja sake.",
      },
      population: {
        title: "Kuch logon par test hua, sab par nahi",
        body: "Models ne German recordings se seekha (1984-2001, ek device company). Bina dobara train kiye US aur China ke hospitals par check hue, jahan theek chale, aur Brazil par, jahan haan/naa calls zyada savdhaan the. Indian ECG abhi test nahi hue.",
        why: "Model un logon aur machines par alag behave kar sakta hai jo usne nahi dekhe. Evidence page har test aur uske numbers dikhata hai.",
      },
      photos: {
        title: "Paper ECG ki photo: abhi nahi",
        body: "Printout ki photo aur scan padhna abhi ban raha hai aur test ho raha hai. Jab tak checks pass na ho, reader sirf recording files leta hai.",
        why: "Photo mein detail kho jaati hai, aur kharab photo reading badal sakti hai. Aapki padhne se pehle hum naapte hain kitna.",
      },
    },
    evidence: "Saboot dekhein",
  },
};
