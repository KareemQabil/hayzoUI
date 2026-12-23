/**
 * Labelled pairs, DEV split: rules and weights were tuned on these. Invented people; no record of a real person.
 * Row: label (S same person, D different people) | phenomenon | name a | name b | flags. Flags: see ./build.ts.
 */
export const DEV_ROWS = `
S|space|محمد عبدالله|محمد عبد الله|p
S|space|عبدالرحمن سالم|عبد الرحمن سالم|p
S|space|خالد أبوبكر|خالد أبو بكر|e
S|space|نورالدين حسن|نور الدين حسن|p
S|space|هبة جادالله|هبة جاد الله|p
S|space|كريم عبد  العزيز فهمي|كريم عبدالعزيز فهمي|q
S|space|سيف الإسلام مراد|سيفالإسلام مراد|p
S|space|طارق عبدربه|طارق عبد ربه|e
S|space|سامي ابوالعلا الشناوي|سامي أبو العلا الشناوي|
S|space|عبد الحميد عبدالمنعم زهران|عبدالحميد عبد المنعم زهران|q
S|spelling|علي حسن|على حسن|p
S|spelling|فاطمة مصطفى|فاطمه مصطفي|p
S|spelling|إبراهيم أحمد لطفي|ابراهيم احمد لطفى|e
S|spelling|يحيى زكريا|يحيي زكريا|p
S|spelling|إسراء هاني|اسرا هانى|p
S|spelling|مؤمن رؤوف|مومن رءوف|p
S|spelling|سارة منصور|سارا منصور|p
S|spelling|داود إسحاق|داوود اسحق|e
S|spelling|آمنة ياسين|امنه يس|p
S|spelling|ليلى عبد الهادي الجوهري|ليلي عبدالهادى الجوهرى|q
S|spelling|هدى رضا|هدي رضا|pt
S|spelling|إسماعيل الشافعي|اسماعيل الشافعى|p
S|tashkeel|مُحَمَّد عَلِيّ|محمد علي|p
S|tashkeel|مـحـمـد سـعـيـد|محمد سعيد|p
S|tashkeel|هُدًى كمال|هدى كمال|e
S|tashkeel|عُمَر خَيْرَت|عمر خيرت|p
S|tashkeel|أحمد‏ نبيل|أحمد نبيل|p
S|tashkeel|علی رضوان|علي رضوان|p
S|middle|محمد أحمد الشرقاوي|محمد أحمد حسن الشرقاوي|p
S|middle|كريم سامي|كريم سامي عبد الفتاح البنا|p
S|middle|منى خليل إبراهيم|منى خليل إبراهيم الدمنهوري|p
S|middle|ياسر البحيري|ياسر محمود البحيري|pe
S|middle|هشام علي بركات|هشام علي محمد بركات|n
S|middle|ريهام فوزي|ريهام فوزي صادق|e
S|middle|تامر عادل القناوي|تامر عادل|p
S|middle|أحمد محمد|أحمد محمد محمود علي|p
S|middle|وائل درويش|وائل حسني درويش|p
S|title|د. سامي الحلبي|سامي الحلبي|p
S|title|م/ خالد منصور|خالد منصور|p
S|title|أ.د. هالة مؤمن|د. هالة مؤمن|e
S|title|الحاج محمود رزق|محمود رزق|p
S|title|المهندس شريف نجيب|م. شريف نجيب|p
S|title|الأستاذة نجوى كامل|نجوى كامل|p
S|title|Dr. Sami Shaheen|Sami Shaheen|p
S|title|السيد/ عماد فتحي|عماد فتحي|p
S|title|السيدة/ ليلى حسن|ليلى حسن|e
S|lineage|خالد بن ماجد العتيبي|خالد ماجد العتيبي|p
S|lineage|سعود بن فهد بن ناصر الدوسري|سعود فهد ناصر الدوسري|p
S|lineage|نورة بنت سعد القحطاني|نورة سعد القحطاني|p
S|lineage|عبدالعزيز بن عبدالرحمن المطيري|عبد العزيز عبد الرحمن المطيري|e
S|lineage|ابن حازم الحربي|بن حازم الحربي|p
S|lineage|تركي بن سلطان آل حمدان|تركي سلطان آل حمدان|p
S|kunya|محمد أبو زيد|محمد ابوزيد|p
S|kunya|حسن أبي طالب|حسن أبو طالب|p
S|kunya|حسن أبا الخيل|حسن أبو الخيل|p
S|kunya|جمال بو خالد|جمال أبو خالد|p
S|kunya|منى أبو العلا|منى ابو العلا|e
S|latin|محمد عبدالله|Mohamed Abdallah|p
S|latin|محمد عبد الله|Muhammad Abd Allah|p
S|latin|أحمد حسن|Ahmed Hassan|p
S|latin|أحمد حسين|Ahmad Hussein|p
S|latin|يوسف عبد الرحمن|Youssef Abdelrahman|p
S|latin|يوسف إبراهيم|Yousef Ibrahim|e
S|latin|خالد السيد|Khaled Elsayed|p
S|latin|مصطفى محمود|Mostafa Mahmoud|p
S|latin|فاطمة علي|Fatma Ali|p
S|latin|عمر شريف|Omar Sherif|p
S|latin|عمرو دياب|Amr Diab|p
S|latin|عائشة سالم|Aisha Salem|e
S|latin|حسام الدين فؤاد|Hossam Eldin Fouad|p
S|latin|نور الدين شوقي|Nour El-Din Shawky|p
S|latin|طارق الشرقاوي|Tarek El Sharkawy|p
S|latin|عبد العزيز الغامدي|Abdulaziz Al-Ghamdi|p
S|latin|هاني شاكر|Hany Shaker|p
S|latin|إيمان جمال|Eman Gamal|p
S|latin|ياسمين صبري|Yasmin Sabry|e
S|latin|عبد الرحمن القحطاني|Abdul Rahman Al Qahtani|p
S|latin|أبو بكر سالم|Abu Bakr Salem|p
S|latin|ضياء رشوان|Diaa Rashwan|p
S|latin|غادة وجدي|Ghada Wagdy|p
S|latin|خديجة نصر|Khadija Nasr|p
S|latlat|Mohamed Ali|Muhammad Aly|p
S|latlat|Abdullah Hassan|Abdallah Hasan|p
S|latlat|Youssef Nabil|Yusuf Nabeel|e
S|latlat|Ahmed El Sharkawy|Ahmad Elsharqawi|p
S|latlat|Mustafa Kamal|Moustafa Kamal|p
S|latlat|Hussein Fahmy|Hussain Fahmi|p
S|chat|محمد حسن|Mo7amed 7assan|p
S|chat|خالد عادل|5aled 3adel|p
S|chat|عمر طارق|3omar Tare2|p
S|chat|محمد علي|Mhmd Ali|p
S|chat|عبد الله سعيد|3abdallah Sa3id|p
S|chat|رحاب صلاح|Re7ab Sala7|e
S|order|العتيبي، خالد ماجد|خالد ماجد العتيبي|p
S|order|Abdallah, Mohamed|Mohamed Abdallah|p
S|order|الشرقاوي محمد أحمد|محمد أحمد الشرقاوي|p
S|typo|محمد عبدالله|محمد عبداالله|p
S|typo|شهيرة البلتاجي|شهيرة البلتجي|p
S|typo|ميادة الدسوقي|ميادة الدسوفي|p
S|typo|Ahmed Mansour|Ahmed Mansuor|p
S|name-only|شاهندة مجدي الطوبجي|شاهنده مجدى الطوبجى|
S|name-only|نهاوند رمزي كشميري|نهاوند رمزي كشميري|q
S|name-only|ميسون عبد القوي الترجمان|ميسون عبدالقوي الترجمان|
S|identifier|محمد أحمد|محمد أحمد|n
S|identifier|سلمى أيمن حجازي|سلمي ايمن حجازي|nq
S|identifier|عبير فاروق|عبير فاروق|pd
S|identifier|جيهان راغب|جيهان راغب|es
S|identifier|محمد سيد أحمد|محمد سيد احمد|ni
D|near-name|علاء حسن|علا حسن|p
D|near-name|أمين فؤاد|أمينة فؤاد|p
D|near-name|سعيد كمال|سعد كمال|p
D|near-name|نور سمير|نورا سمير|p
D|near-name|حسن محمود|حسين محمود|p
D|near-name|محمد إبراهيم|محمود إبراهيم|p
D|near-name|أحمد رشدي|حمد رشدي|p
D|near-name|خالد وهبة|خالدة وهبة|p
D|near-name|سامر نعيم|سمير نعيم|p
D|near-name|سالم حمدي|سلمى حمدي|p
D|near-name|عمر فاروق|عمرو فاروق|p
D|near-name|كريم سلامة|كريمة سلامة|p
D|near-name|هنا مجدي|هناء مجدي|p
D|near-name|ماهر حافظ|مها حافظ|p
D|near-name|عبد الرحمن جلال|عبد الرحيم جلال|p
D|near-name|عبد الحليم غانم|عبد العليم غانم|p
D|near-name|عبد الله مراد|عبيد الله مراد|p
D|near-name|رامي شوقي|رامز شوقي|p
D|near-name|فريد نصار|فريدة نصار|q
D|near-name|رنا عاطف|رانيا عاطف|p
D|near-name|جميل عوض|جميلة عوض|pt
D|near-name|حامد زيدان|حمد زيدان|p
D|near-name|عائشة منير|عيشة رضوان|q
D|near-name|وليد طلعت|خالد طلعت|p
D|near-name|زينة فارس|زينب فارس|p
D|near-name|شادي بدر|شادية بدر|p
D|near-name|هاني عزت|هانيا عزت|p
D|near-name|سيد مرعي|سيدة مرعي|p
D|near-name|علي حلمي|عالية حلمي|p
D|near-name|علياء سمير|علي سمير|p
D|near-name|سوسن بهجت|سوزان بهجت|p
D|near-name|بسمة عفيفي|باسم عفيفي|p
D|near-name|معتز شلبي|معتصم شلبي|p
D|near-name|عادل بكري|عدلي بكري|p
D|near-name|نادر حجاج|نادية حجاج|p
D|family|أحمد محمد علي|خالد محمد علي|p
D|family|منى محمد علي|هدى محمد علي|p
D|family|كريم عادل صبحي|سارة عادل صبحي|ps
D|family|محمد حسن|فاطمة علي|p
D|family|يوسف أشرف النجار|مريم أشرف النجار|pe
D|family|إبراهيم فتحي|سعاد كامل|pes
D|family|عمر ياسر البدري|علي ياسر البدري|p
D|family|آية هشام|إيمان هشام|p
D|family|ندى طارق|هدى طارق|p
D|family|حسام مجدي عطية|هشام مجدي عطية|p
D|family|زياد سمير جبر|إياد سمير جبر|p
D|family|مروان خالد|مروة خالد|p
D|family|Ahmed Samir|Mona Samir|p
D|family|أحمد سمير|Mona Samir|p
D|family|محمد جابر|محمود جابر|ps
D|family|رضا كمال|رشا كمال|p
D|family|لينا وائل|لين وائل|p
D|family|عبد الله صالح|عبد الرحمن صالح|p
D|parent|محمد أحمد حسن|أحمد حسن|p
D|parent|أحمد محمد|محمد أحمد|p
D|parent|علي محمود السيد|محمود السيد|p
D|parent|سالم بن راشد الدوسري|راشد بن سالم الدوسري|p
D|parent|كريم حسين فهمي|حسين فهمي|ps
D|parent|Omar Khaled Hassan|Khaled Hassan|p
D|parent|محمد خالد|خالد محمد|p
D|parent|مصطفى إبراهيم علي|إبراهيم علي|pe
D|uncle|محمد علي الشاذلي|محمد أحمد علي الشاذلي|p
D|uncle|خالد إبراهيم|خالد محمود إبراهيم|p
D|uncle|أحمد حسن الديب|أحمد سعيد حسن الديب|p
D|uncle|محمود الجمال|محمود فتحي الجمال|p
D|uncle|حسن محمد|حسن علي محمد|ps
D|common-name|محمد أحمد|محمد أحمد|q
D|common-name|محمد علي|محمد على|q
D|common-name|أحمد محمد محمود|أحمد محمد محمود|q
D|common-name|محمود حسن|محمود حسن|
D|common-name|محمد السيد|محمد السيد|qt
D|common-name|فاطمة محمد|فاطمه محمد|q
D|common-name|أحمد إبراهيم|Ahmed Ibrahim|q
D|common-name|Mohamed Ahmed|Mohammed Ahmed|qf
D|common-name|عبد الله محمد|عبدالله محمد|q
D|common-name|محمد حسن علي|محمد حسن علي|q
D|common-name|محمد القحطاني|محمد القحطاني|q
D|common-name|علي إبراهيم أحمد|علي ابراهيم احمد|qd
D|common-name|محمد عبد الله|محمد عبدالله علي|q
D|common-name|مصطفى أحمد محمد|مصطفي احمد محمد|q
D|common-name|أحمد علي|أحمد علي|s
D|id-conflict|محمد أحمد علي|محمد أحمد علي|x
D|id-conflict|محمد أحمد علي|محمد أحمد علي|px
D|id-conflict|حسن فتحي|حسن فتحي|xe
D|id-conflict|هبة سامي|هبه سامي|xps
D|id-conflict|سعيد القرني|سعيد القرني|x
D|id-conflict|خالد عمر|Khaled Omar|px
D|id-conflict|نادية عزمي|نادية عزمي|xpe
D|id-conflict|أيمن شوقي|ايمن شوقى|y
D|aal|محمد آل سعود|محمد السعود|
D|aal|سالم آل حمدان|سالم الحمدان|p
D|aal|ناصر آل راشد|ناصر الراشد|p
D|aal|فيصل ال ثاني|فيصل الثاني|q
D|latin-near|Hassan Fathy|Hussein Fathy|p
D|latin-near|Mohamed Zaki|Mahmoud Zaki|p
D|latin-near|سمير لبيب|Samer Labib|p
D|latin-near|سامر لبيب|Samir Labib|p
D|latin-near|علا ماهر|Alaa Maher|p
D|latin-near|علاء ماهر|Ola Maher|p
D|latin-near|أمينة شكري|Amin Shoukry|p
D|latin-near|عمرو أنور|Omar Anwar|p
D|latin-near|عمر أنور|Amr Anwar|p
D|latin-near|حسن رجب|Hussein Ragab|p
D|latin-near|سعد عيسى|Saeed Eissa|p
D|latin-near|Karim Lotfy|Karima Lotfy|p
D|latin-near|Said Amer|Saad Amer|p
D|latin-near|Yousef Mourad|Joseph Mourad|p
D|latin-near|نور مدحت|Noura Medhat|p
D|latin-near|خالد زكي|Khalida Zaki|p
D|latin-near|محمد منير|Mahmoud Mounir|p
D|latin-near|أحمد منير|Hamed Mounir|p
D|latin-near|عماد فكري|Ahmed Fekry|p
D|latin-near|هاني جورج|Hana George|p
D|gender|نور علي|نور علي|pG
D|gender|السيدة نور حسني|الأستاذ نور حسني|p
D|gender|صباح بن سعد|صباح بنت سعد|p
D|gender|الحاج رضا صابر|الحاجة رضا صابر|p
D|father|محمد أحمد حسن|محمد محمود حسن|q
D|father|كريم علي فؤاد|كريم حسن فؤاد|p
D|father|سارة محمد عبد الله|سارة أحمد عبد الله|p
D|father|علي حسن الزهراني|علي حسين الزهراني|p
D|father|عمر سعيد|عمر سعد|p
D|father|محمد أمين|محمد أمينة|p
D|father|هدى إبراهيم سالم|هدى إبراهيم سليم|q
D|father|خالد ماجد العتيبي|خالد ماجد الحربي|q
D|father|يوسف نادر|يوسف نديم|p
D|father|Ali Hassan|Ali Hussein|p
D|unrelated|سمير غانم فؤاد|هدى سلطان رزق|q
D|unrelated|كريم وجيه|ماجد لطيف|x
D|unrelated|سلوى أنيس|Tamer Hosny Adel|q
D|unrelated|محمد|محمد|q
D|unrelated|أحمد|أحمد|
D|placeholder|محمد حسن|محمد حسن|z
D|placeholder|هاني توفيق|سعيد جمعة|z
D|placeholder|مصطفى كمال|مصطفى كمال|Z
D|role-mail|أحمد جمال|أحمد جمال|qm
D|role-mail|سامح عوني|دينا عوني|qm
`
