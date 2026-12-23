/**
 * Labelled pairs, TEST split: written before the engine, by the same author, and run once when the rules were
 * finished. That run is the result the README reports. One name it exposed («طه», spelled «Taha») was then added to
 * the lexicon, so this file is no longer untouched: a later change of the rules needs a new split. Invented people;
 * no record of a real person.
 * Row: label (S same person, D different people) | phenomenon | name a | name b | flags. Flags: see ./build.ts.
 */
export const TEST_ROWS = `
S|space|حازم عبدالسلام|حازم عبد السلام|p
S|space|عبدالله يونس|عبد الله يونس|p
S|space|عبد الرحمن أبوزيد|عبدالرحمن أبو زيد|e
S|space|صلاح الدين رفعت|صلاحالدين رفعت|p
S|space|بهاء الدين توفيق|بهاءالدين توفيق|p
S|space|عطا الله قنديل|عطاالله قنديل|p
S|space|عبد النبي سرحان|عبدالنبي سرحان|e
S|space|رفيق عبد  الغفار حواس|رفيق عبدالغفار حواس|q
S|space|جيلان ابو النجا الطحاوي|جيلان أبوالنجا الطحاوي|
S|space|علاء الدين محفوظ|علاءالدين محفوظ|p
S|spelling|هبة عيسى|هبه عيسي|p
S|spelling|موسى أيوب|موسي ايوب|p
S|spelling|إيناس لطفي|ايناس لطفى|e
S|spelling|شيماء رأفت|شيما رافت|p
S|spelling|عبد الرؤوف سلام|عبد الرءوف سلام|p
S|spelling|لبنى مأمون|لبني مامون|p
S|spelling|زكريا موسى عطية|زكريا موسى عطيه|p
S|spelling|هارون صبري|هرون صبرى|p
S|spelling|إسلام شكري|اسلام شكرى|e
S|spelling|نجلاء مرسي|نجلا مرسى|p
S|spelling|سليمان الراجحي|سليمان الراجحى|p
S|spelling|رقية المهدي الخولي|رقيه المهدى الخولى|q
S|tashkeel|حَسَن فَتْحِي|حسن فتحي|p
S|tashkeel|خـالـد جـمـال|خالد جمال|p
S|tashkeel|سَلْمَى رَشاد|سلمى رشاد|e
S|tashkeel|زیاد کریم|زياد كريم|p
S|tashkeel|‏محمود شاهين|محمود شاهين|p
S|tashkeel|مَرْيَم نَصْر|مريم نصر|p
S|middle|أحمد علي المنشاوي|أحمد علي حسين المنشاوي|p
S|middle|شيرين ماهر|شيرين ماهر أبو الفتوح|p
S|middle|إيهاب كمال زاهر|إيهاب كمال زاهر الأسيوطي|p
S|middle|باسم الفيومي|باسم رأفت الفيومي|pe
S|middle|نهى سعيد جودة|نهى سعيد أحمد جودة|n
S|middle|أشرف حلمي|أشرف حلمي ثابت|e
S|middle|رانيا جمال البيومي|رانيا جمال|p
S|middle|محمد حسن|محمد حسن علي إبراهيم|p
S|middle|عصام سرور|عصام بهاء سرور|p
S|title|د. رامي النجار|رامي النجار|p
S|title|م. وليد عاشور|وليد عاشور|p
S|title|أ/ منى عبد الفتاح|منى عبدالفتاح|e
S|title|الحاجة زينب عوض|زينب عوض|p
S|title|الدكتورة سحر لطفي|د. سحر لطفي|p
S|title|الأستاذ باهر سليم|باهر سليم|p
S|title|Eng. Karim Nassar|Karim Nassar|p
S|title|الشيخ/ ناصر الدوسري|ناصر الدوسري|p
S|title|Mrs. Dina Fawzy|Dina Fawzy|e
S|lineage|فهد بن سعد الغامدي|فهد سعد الغامدي|p
S|lineage|ماجد بن خالد بن علي الشهري|ماجد خالد علي الشهري|p
S|lineage|ريم بنت عبدالله العنزي|ريم عبد الله العنزي|p
S|lineage|بندر بن عبد المحسن السبيعي|بندر عبدالمحسن السبيعي|e
S|lineage|يوسف ابن علي|يوسف بن علي|p
S|lineage|مشعل بن نايف آل زايد|مشعل نايف آل زايد|p
S|kunya|علي أبو شادي|علي ابوشادي|p
S|kunya|سعيد أبي بكر|سعيد أبو بكر|p
S|kunya|ناصر أبا حسين|ناصر أبو حسين|p
S|kunya|راشد بو سعيد|راشد أبو سعيد|p
S|kunya|هالة أبو الفضل|هالة ابو الفضل|e
S|latin|أحمد عبد الله|Ahmed Abdullah|p
S|latin|محمد حسين|Mohammed Hussain|p
S|latin|محمود حسن|Mahmoud Hassan|p
S|latin|عبد الرحمن خالد|Abdulrahman Khalid|p
S|latin|سارة إبراهيم|Sara Ibrahim|p
S|latin|مريم يوسف|Mariam Youssef|e
S|latin|طه حسني|Taha Hosny|p
S|latin|علي مصطفى|Ali Mustafa|p
S|latin|هبة صلاح|Heba Salah|p
S|latin|زينب شعبان|Zeinab Shaaban|p
S|latin|عمرو عادل|Amr Adel|p
S|latin|عثمان جابر|Othman Gaber|e
S|latin|سيف الدين حاتم|Seif El Din Hatem|p
S|latin|شمس الدين رأفت|Shams Eldin Raafat|p
S|latin|ماجد المنياوي|Maged Elminyawy|p
S|latin|سلطان العتيبي|Sultan Al-Otaibi|p
S|latin|وائل غنيم|Wael Ghoneim|p
S|latin|أسماء بدوي|Asmaa Badawy|p
S|latin|دعاء ربيع|Doaa Rabie|e
S|latin|عبد المجيد الزهراني|Abdul Majeed Al Zahrani|p
S|latin|أبو الحسن شاذلي|Abu Elhassan Shazly|p
S|latin|رضا هلال|Reda Helal|p
S|latin|جيهان قاسم|Gihan Kassem|p
S|latin|لطيفة ذكي|Latifa Zaki|p
S|latlat|Mahmoud Saleh|Mahmud Salih|p
S|latlat|Abdelrahman Tarek|Abdulrahman Tarik|p
S|latlat|Khaled Mansour|Khalid Mansoor|e
S|latlat|Hany El Gohary|Hani Elgohary|p
S|latlat|Fatma Said|Fatima Saeed|p
S|latlat|Ibrahim Osman|Ebrahim Othman|p
S|chat|أحمد حلمي|A7med 7elmy|p
S|chat|خليل عامر|5alil 3amer|p
S|chat|علي نبيل|3ali Nabil|p
S|chat|محمد خالد|Mhmd Khaled|p
S|chat|عبد الرحمن سعد|3abdelra7man Sa3d|p
S|chat|حنان فتحي|7anan Fat7y|e
S|order|الحربي، سلطان نايف|سلطان نايف الحربي|p
S|order|Hassan, Ahmed|Ahmed Hassan|p
S|order|المنياوي أحمد سالم|أحمد سالم المنياوي|p
S|typo|أحمد شعبان|أحممد شعبان|p
S|typo|نيفين الزغبي|نيفين الزعبي|p
S|typo|صفوت الحناوي|صفوت الحنواي|p
S|typo|Khaled Barakat|Khaled Baraket|p
S|name-only|بثينة شوكت الأزميرلي|بثينه شوكت الازميرلى|
S|name-only|كاميليا درويش صهيوني|كاميليا درويش صهيوني|q
S|name-only|رويدا عبد الباسط الكحلاوي|رويدا عبدالباسط الكحلاوي|
S|identifier|أحمد علي|أحمد علي|n
S|identifier|دينا أكرم الصواف|دينا اكرم الصواف|nq
S|identifier|حنان وهبي|حنان وهبي|pd
S|identifier|مدحت ناجي|مدحت ناجي|es
S|identifier|علي سيد محمود|على سيد محمود|ni
D|near-name|سماء فوزي|سما فوزي|p
D|near-name|نبيل راشد|نبيلة راشد|p
D|near-name|رشيد خطاب|رشاد خطاب|p
D|near-name|هند سلامة|هنادي سلامة|p
D|near-name|محمد القاضي|محمود القاضي|p
D|near-name|حسن عبد الله|حسين عبد الله|p
D|near-name|سمير حسان|سميرة حسان|p
D|near-name|ياسر رمضان|ياسين رمضان|p
D|near-name|عمر الجندي|عمرو الجندي|p
D|near-name|ماجد عمران|ماجدة عمران|p
D|near-name|عبد العزيز نوح|عبد المعز نوح|p
D|near-name|عبد الحكيم برهام|عبد الحليم برهام|p
D|near-name|عبد القادر عيد|عبد القدير عيد|p
D|near-name|سالم فرج|سليم فرج|p
D|near-name|ناصر عمار|نصر عمار|p
D|near-name|لطفي بركات|لطيفة بركات|q
D|near-name|صالح شعراوي|صلاح شعراوي|p
D|near-name|عزة طنطاوي|عز طنطاوي|p
D|near-name|أسامة خضر|سامية خضر|p
D|near-name|زكي دياب|زكية دياب|pt
D|near-name|ريم قاسم|ريما قاسم|p
D|near-name|هالة نور|هلا نور|p
D|near-name|فارس طاهر|فراس طاهر|p
D|near-name|سارة بدير|سيرة بدير|q
D|near-name|جمال حشيش|جميل حشيش|p
D|near-name|عفاف صقر|عفت صقر|p
D|near-name|منى الباز|منير الباز|p
D|near-name|أيمن حسونة|أيمان حسونة|p
D|near-name|دعاء جودت|دعد جودت|p
D|near-name|راضي حمزة|راضية حمزة|p
D|near-name|بدر النمر|بدرية النمر|p
D|near-name|صفا الليثي|صفاء الليثي|p
D|near-name|أنس قطب|أنيس قطب|p
D|near-name|طاهر العدوي|طه العدوي|p
D|near-name|نهى زهدي|نهال زهدي|p
D|family|محمد سعيد حسن|أحمد سعيد حسن|p
D|family|ريم طارق علي|ريهام طارق علي|p
D|family|مازن وليد شحاتة|جنى وليد شحاتة|ps
D|family|محمود فاروق|زينب عبد العال|p
D|family|ياسين كريم الصاوي|تمارا كريم الصاوي|pe
D|family|عبد المنعم رزق|سميحة جابر|pes
D|family|أنس محمود الهواري|يونس محمود الهواري|p
D|family|شهد باسم|رغد باسم|p
D|family|منة أيمن|هنا أيمن|p
D|family|حازم رجب|حاتم رجب|p
D|family|سيف عمر الفقي|شريف عمر الفقي|p
D|family|عمار ياسر|عمر ياسر|p
D|family|Youssef Adel|Yasmine Adel|p
D|family|يوسف عادل|Yasmine Adel|p
D|family|حسن نصار|حسناء نصار|ps
D|family|هدير ممدوح|هديل ممدوح|p
D|family|فرح سليمان|فرحة سليمان|p
D|family|عبد العزيز فيصل|عبد الله فيصل|p
D|parent|خالد محمود سعيد|محمود سعيد|p
D|parent|حسن علي|علي حسن|p
D|parent|طارق عمر الشامي|عمر الشامي|p
D|parent|فيصل بن تركي العنزي|تركي بن فيصل العنزي|p
D|parent|نادر جلال عزام|جلال عزام|ps
D|parent|Ahmed Mostafa Kamel|Mostafa Kamel|p
D|parent|إبراهيم يوسف|يوسف إبراهيم|p
D|parent|سامي عبد الله حامد|عبد الله حامد|pe
D|uncle|أحمد محمود الصعيدي|أحمد خالد محمود الصعيدي|p
D|uncle|يوسف عبد الله|يوسف سامي عبد الله|p
D|uncle|علي سالم الغامدي|علي فهد سالم الغامدي|p
D|uncle|إبراهيم الحداد|إبراهيم نبيل الحداد|p
D|uncle|محمد مصطفى|محمد عمر مصطفى|ps
D|common-name|أحمد محمد|أحمد محمد|q
D|common-name|محمد حسن|محمد حسن|q
D|common-name|محمد إبراهيم علي|محمد ابراهيم على|q
D|common-name|أحمد السيد|احمد السيد|
D|common-name|محمود علي|محمود علي|qt
D|common-name|مريم أحمد|مريم احمد|q
D|common-name|محمد مصطفى|Mohamed Mostafa|q
D|common-name|Ahmed Ali|Ahmad Ali|qf
D|common-name|عبد الرحمن أحمد|عبدالرحمن أحمد|q
D|common-name|أحمد حسن محمد|أحمد حسن محمد|q
D|common-name|عبد الله الغامدي|عبدالله الغامدي|q
D|common-name|حسن محمد علي|حسن محمد على|qd
D|common-name|علي حسن|علي حسن محمود|q
D|common-name|إبراهيم محمد أحمد|ابراهيم محمد احمد|q
D|common-name|محمد محمود|محمد محمود|s
D|id-conflict|أحمد محمد إبراهيم|أحمد محمد إبراهيم|x
D|id-conflict|علي محمد حسن|علي محمد حسن|px
D|id-conflict|رامي سعد|رامي سعد|xe
D|id-conflict|سناء بكري|سناء بكرى|xps
D|id-conflict|محمد الشمري|محمد الشمري|x
D|id-conflict|طارق علي|Tarek Ali|px
D|id-conflict|عزة حمدان|عزة حمدان|xpe
D|id-conflict|وسام فخري|وسام فخرى|y
D|aal|خالد آل نهيان|خالد النهيان|
D|aal|فهد آل سعود|فهد السعود|p
D|aal|علي آل مبارك|علي المبارك|p
D|aal|حمد ال خليفة|حمد الخليفة|q
D|latin-near|Hasan Nour|Husain Nour|p
D|latin-near|Mohammed Reda|Mahmood Reda|p
D|latin-near|سليم حداد|Salem Haddad|p
D|latin-near|سالم حداد|Selim Haddad|p
D|latin-near|هنا رفيق|Hanaa Rafik|p
D|latin-near|نبيلة عوف|Nabil Ouf|p
D|latin-near|ناصر عثمان|Nasr Osman|p
D|latin-near|عمر بهاء|Amr Bahaa|p
D|latin-near|عمرو بهاء|Omar Bahaa|p
D|latin-near|حسين فريد|Hassan Farid|p
D|latin-near|سعيد جمال|Saad Gamal|p
D|latin-near|Farid Hosny|Farida Hosny|p
D|latin-near|Salah Fouad|Saleh Fouad|p
D|latin-near|Ibrahim Naguib|Abraham Naguib|p
D|latin-near|منى شفيق|Mounir Shafik|p
D|latin-near|سمير رشاد|Samira Rashad|p
D|latin-near|محمود حجازي|Mohamed Hegazy|p
D|latin-near|حامد البنا|Ahmed Elbanna|p
D|latin-near|جمال زهير|Gamila Zoheir|p
D|latin-near|رامي صدقي|Rania Sedky|p
D|gender|صباح حسن|صباح حسن|pG
D|gender|الأستاذة جيهان نور|السيد/ جيهان نور|p
D|gender|نور بن سالم|نور بنت سالم|p
D|gender|الحاج عفت كمال|الحاجة عفت كمال|p
D|father|أحمد علي سعيد|أحمد حسن سعيد|q
D|father|منى سمير حلمي|منى نبيل حلمي|p
D|father|خالد إبراهيم عمر|خالد مصطفى عمر|p
D|father|سعد خالد الشهري|سعد خليل الشهري|p
D|father|كريم حسن|كريم حسين|p
D|father|نور فريد|نور فريدة|p
D|father|سلوى محمد كامل|سلوى محمد كمال|q
D|father|فهد ناصر السبيعي|فهد ناصر المطيري|q
D|father|عادل سامي|عادل سليمان|p
D|father|Omar Mohamed|Omar Mahmoud|p
D|unrelated|نبيل لبيب عوض|سهير زكي حنفي|q
D|unrelated|رشدي وديع|هشام كرم|x
D|unrelated|مها بهنسي|Wael Kamal Fahmy|q
D|unrelated|علي|علي|q
D|unrelated|فاطمة|فاطمه|
D|placeholder|أحمد حسن|أحمد حسن|z
D|placeholder|لبيب حبيب|نرمين فكري|z
D|placeholder|عمر علي|عمر علي|Z
D|role-mail|محمد جمال|محمد جمال|qm
D|role-mail|شريف حمدي|نهلة حمدي|qm
`
