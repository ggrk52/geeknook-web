/**
 * GeekNook Product Catalog & Content Data
 * Structured strictly according to the new 11-block mockup specification
 */

const GEEKNOOK_DATA = {
  // --- 1. ДОСКИ GEEK NOOK ---
  boards: [
    {
      id: "focus-station-walnut",
      legacyId: "focus-station-1200",
      title: "Focus Station Walnut",
      subtitle: "Благородный американский орех • 85 см и 116 см",
      category: "boards",
      price: 9990,
      oldPrice: 19999,
      rating: 5.0,
      reviewsCount: 38,
      materials: "Натуральный американский орех, анодированная сталь",
      specs: {
        "Габариты": "85 × 9 × 23 см (или 116 × 9 × 23 см)",
        "Высота": "9 см",
        "Глубина": "23 см",
        "Длина основания": "85 см (Компакт) / 116 см (Простор)",
        "Материал полки": "Натуральный шпон благородного ореха",
        "Опоры": "Стальной профиль с защитным порошковым покрытием",
        "Система крепления": "Фирменный направляющий паз T-Track",
        "Предельная нагрузка": "до 60 кг",
        "Вес": "85 см: 3,85 кг (в коробке 4,0 кг) / 116 см: 5,75 кг (в коробке 6,0 кг)",
        "Артикул (85 см)": "202404201 (SKU 1000830012)",
        "Артикул (116 см)": "202404202 (SKU 1000830013)",
        "Штрихкод (85 см)": "460042888801",
        "Штрихкод (116 см)": "460042888804"
      },
      shortDescr: "Премиальная подставка под монитор из американского ореха. Доступна в 2 размерах: 85 см и 116 см.",
      fullDescr: "Подставка под монитор GEEK NOOK Focus Station из натурального американского ореха с модульной системой T-Track. Поднимает монитор на эргономичную высоту 9 см для глаз, снижая напряжение в шее. Верхний и нижний пазы позволяют закрепить держатели для ноутбука, планшета, наушников или смартфона. Доступна в двух версиях: 85 см (85×9×23 см) и 116 см (116×9×23 см).",
      images: [
        "images/products/202404201-01.webp",
        "images/products/202404201-02.webp",
        "images/products/202404201-03.webp",
        "images/products/202404201-04.webp",
        "images/products/202404201-05.webp",
        "images/products/202404201-06.webp",
        "images/products/202404201-07.webp",
        "images/products/202404201-08.webp",
        "images/products/202404201-09.webp",
        "images/products/202404201-10.webp",
        "images/products/202404201-11.webp"
      ],
      options: {
        lengths: ["85 см", "116 см"]
      },
      optionPrices: {
        "85 см": 9990,
        "116 см": 11990
      },
      optionOldPrices: {
        "85 см": 19999,
        "116 см": 24999
      },
      skus: {
        "85 см": { sku: "1000830012", part: "202404201", barcode: "460042888801", officialName: "Подставка под монитор GEEK NOOK Focus Station 85x9x23 см, Орех", dimensions: "85 × 9 × 23 см", price: 9990, oldPrice: 19999, weight: "3,85 кг", image: "images/products/202404201-01.webp", images: ["images/products/202404201-01.webp", "images/products/202404201-02.webp", "images/products/202404201-03.webp", "images/products/202404201-04.webp", "images/products/202404201-05.webp", "images/products/202404201-06.webp", "images/products/202404201-07.webp", "images/products/202404201-08.webp", "images/products/202404201-09.webp", "images/products/202404201-10.webp", "images/products/202404201-11.webp"] },
        "116 см": { sku: "1000830013", part: "202404202", barcode: "460042888804", officialName: "Подставка под монитор GEEK NOOK Focus Station 116x9x23 см, Орех", dimensions: "116 × 9 × 23 см", price: 11990, oldPrice: 24999, weight: "5,75 кг", image: "images/products/202404202-01.webp", images: ["images/products/202404202-01.webp", "images/products/202404202-02.webp", "images/products/202404202-03.webp", "images/products/202404202-04.webp", "images/products/202404202-05.webp", "images/products/202404202-06.webp", "images/products/202404202-07.webp", "images/products/202404202-08.webp", "images/products/202404202-09.webp", "images/products/202404202-10.webp", "images/products/202404202-11.webp", "images/products/202404202-12.webp"] }
      }
    },
    {
      id: "focus-station-oak",
      legacyId: "focus-board-600",
      title: "Focus Station Oak",
      subtitle: "Натуральный дуб • 85 см и 116 см",
      category: "boards",
      price: 9990,
      oldPrice: 19999,
      rating: 4.9,
      reviewsCount: 34,
      materials: "Натуральный массив и шпон дуба, матовая сталь",
      specs: {
        "Габариты": "85 × 9 × 23 см (или 116 × 9 × 23 см)",
        "Высота": "9 см",
        "Глубина": "23 см",
        "Длина основания": "85 см (Компакт) / 116 см (Простор)",
        "Материал полки": "Натуральный шпон светлого дуба",
        "Опоры": "Сталь с защитным порошковым покрытием",
        "Система крепления": "T-Track модульная система",
        "Предельная нагрузка": "до 60 кг",
        "Вес": "85 см: 3,85 кг (в коробке 4,0 кг) / 116 см: 5,75 кг (в коробке 6,0 кг)",
        "Артикул (85 см)": "2024042003 (SKU 1000830014)",
        "Артикул (116 см)": "2024042004 (SKU 1000830015)",
        "Штрихкод (85 см)": "460042888802",
        "Штрихкод (116 см)": "460042888805"
      },
      shortDescr: "Компактная настольная подставка из натурального дуба с тёплым золотистым отливом. 2 размера: 85 см и 116 см.",
      fullDescr: "Тёплый оттенок натурального дуба придает рабочему месту скандинавский уют и визуальную лёгкость. Фирменная модульная система T-Track позволяет закрепить любые аксессуары GeekNook. Доступна в двух версиях: 85 см (85×9×23 см) и 116 см (116×9×23 см).",
      images: [
        "images/products/2024042003-01.webp",
        "images/products/2024042003-02.webp",
        "images/products/2024042003-03.webp",
        "images/products/2024042003-04.webp",
        "images/products/2024042003-05.webp",
        "images/products/2024042003-06.webp",
        "images/products/2024042003-07.webp",
        "images/products/2024042003-08.webp",
        "images/products/2024042003-09.webp"
      ],
      options: {
        lengths: ["85 см", "116 см"]
      },
      optionPrices: {
        "85 см": 9990,
        "116 см": 11990
      },
      optionOldPrices: {
        "85 см": 19999,
        "116 см": 24999
      },
      skus: {
        "85 см": { sku: "1000830014", part: "2024042003", barcode: "460042888802", officialName: "Подставка под монитор GEEK NOOK Focus Station 85x9x23 см, Дуб", dimensions: "85 × 9 × 23 см", price: 9990, oldPrice: 19999, weight: "3,85 кг", image: "images/products/2024042003-01.webp", images: ["images/products/2024042003-01.webp", "images/products/2024042003-02.webp", "images/products/2024042003-03.webp", "images/products/2024042003-04.webp", "images/products/2024042003-05.webp", "images/products/2024042003-06.webp", "images/products/2024042003-07.webp", "images/products/2024042003-08.webp", "images/products/2024042003-09.webp"] },
        "116 см": { sku: "1000830015", part: "2024042004", barcode: "460042888805", officialName: "Подставка под монитор GEEK NOOK Focus Station 116x9x23 см, Дуб", dimensions: "116 × 9 × 23 см", price: 11990, oldPrice: 24999, weight: "5,75 кг", image: "images/products/2024042004-01.webp", images: ["images/products/2024042004-01.webp", "images/products/2024042004-02.webp", "images/products/2024042004-03.webp", "images/products/2024042004-04.webp", "images/products/2024042004-05.webp", "images/products/2024042004-06.webp", "images/products/2024042004-07.webp", "images/products/2024042004-08.webp", "images/products/2024042004-09.webp", "images/products/2024042004-10.webp", "images/products/2024042004-11.webp"] }
      }
    },
    {
      id: "focus-station-black",
      legacyId: "focus-station-900",
      title: "Focus Station Black",
      subtitle: "Чёрное дерево • 85 см и 116 см",
      category: "boards",
      price: 9990,
      oldPrice: 19999,
      rating: 5.0,
      reviewsCount: 42,
      materials: "Натуральное чёрное дерево, анодированная сталь",
      specs: {
        "Габариты": "85 × 9 × 23 см (или 116 × 9 × 23 см)",
        "Высота": "9 см",
        "Глубина": "23 см",
        "Длина основания": "85 см (Компакт) / 116 см (Простор)",
        "Материал полки": "Натуральный шпон чёрного дерева",
        "Опоры": "Стальной профиль с защитным порошковым покрытием",
        "Система крепления": "Фирменный направляющий паз T-Track",
        "Предельная нагрузка": "до 60 кг",
        "Вес": "85 см: 3,85 кг (в коробке 4,0 кг) / 116 см: 5,75 кг (в коробке 6,0 кг)",
        "Артикул (85 см)": "202404205 (SKU 1000830016)",
        "Артикул (116 см)": "2024042006 (SKU 1000830017)",
        "Штрихкод (85 см)": "460042888803",
        "Штрихкод (116 см)": "460042888806"
      },
      shortDescr: "Флагманская подставка под монитор с модульной направляющей T-Track. Идеальная геометрия и премиальная текстура тёмного дерева. 2 размера: 85 см и 116 см.",
      fullDescr: "Подставка под монитор GEEK NOOK Focus Station из натурального чёрного дерева с модульной системой T-Track для удобной настройки под себя. Поднимает монитор на эргономичную высоту 9 см для глаз, снижая напряжение в шее. Верхний и нижний пазы позволяют закрепить держатели для ноутбука, планшета, наушников или смартфона. Доступна в двух версиях: 85 см (85×9×23 см) и 116 см (116×9×23 см).",
      images: [
        "images/products/202404205-01.webp",
        "images/products/202404205-02.webp",
        "images/products/202404205-03.webp",
        "images/products/202404205-04.webp",
        "images/products/202404205-05.webp",
        "images/products/202404205-06.webp",
        "images/products/202404205-07.webp",
        "images/products/202404205-08.webp",
        "images/products/202404205-09.webp",
        "images/products/202404205-10.webp"
      ],
      options: {
        lengths: ["85 см", "116 см"]
      },
      optionPrices: {
        "85 см": 9990,
        "116 см": 11990
      },
      optionOldPrices: {
        "85 см": 19999,
        "116 см": 24999
      },
      skus: {
        "85 см": { sku: "1000830016", part: "202404205", barcode: "460042888803", officialName: "Подставка под монитор GEEK NOOK Focus Station 85x9x23 см, Чёрный", dimensions: "85 × 9 × 23 см", price: 9990, oldPrice: 19999, weight: "3,85 кг", image: "images/products/202404205-01.webp", images: ["images/products/202404205-01.webp", "images/products/202404205-02.webp", "images/products/202404205-03.webp", "images/products/202404205-04.webp", "images/products/202404205-05.webp", "images/products/202404205-06.webp", "images/products/202404205-07.webp", "images/products/202404205-08.webp", "images/products/202404205-09.webp", "images/products/202404205-10.webp"] },
        "116 см": { sku: "1000830017", part: "2024042006", barcode: "460042888806", officialName: "Подставка под монитор GEEK NOOK Focus Station 116x9x23 см, Чёрный", dimensions: "116 × 9 × 23 см", price: 11990, oldPrice: 24999, weight: "5,75 кг", image: "images/products/2024042006-01.webp", images: ["images/products/2024042006-01.webp", "images/products/2024042006-02.webp", "images/products/2024042006-03.webp", "images/products/2024042006-04.webp", "images/products/2024042006-05.webp", "images/products/2024042006-06.webp", "images/products/2024042006-07.webp", "images/products/2024042006-08.webp", "images/products/2024042006-09.webp", "images/products/2024042006-10.webp", "images/products/2024042006-11.webp", "images/products/2024042006-12.webp"] }
      }
    }
  ],

  // --- 2. АКСЕССУАРЫ ---
  accessories: [
    {
      id: "headphone-stand",
      title: "Headphone Stand",
      subtitle: "Подставка для наушников",
      category: "accessories",
      price: 1990,
      oldPrice: 2999,
      sku: "GN-ACC-001",
      part: "202404207",
      barcode: "460042888810",
      rating: 4.9,
      reviewsCount: 42,
      materials: "Сталь, премиальный шерстяной фетр",
      specs: {
        "Артикул": "202404207 (SKU GN-ACC-001)",
        "Штрихкод (EAN13)": "460042888810",
        "Габариты": "28,6 × 3,7 × 10,6 см",
        "Вес": "210 г (в коробке 0,25 кг)",
        "Совместимость": "Все типы полноразмерных наушников (AirPods Max, Sony, Bose, Sennheiser)",
        "Крепление": "В паз T-Track подставки Focus Station",
        "Защита": "Мягкая накладка из плотного шерстяного фетра",
        "Цвет": "Матовый чёрный"
      },
      shortDescr: "Кронштейн для наушников с фетровой подложкой. Крепится в паз T-Track и всегда держит наушники под рукой.",
      fullDescr: "Кронштейн для наушников подходит для всех полноразмерных моделей. Крепится к любой модели подставки GEEK NOOK Focus Station, свободно перемещается по длине и фиксируется. Изготавливается из стали, контактная дуга проложена плотным фетром, исключающим царапины и деформацию оголовья.",
      images: [
        "images/products/202404207-01.webp",
        "images/products/202404207-02.webp",
        "images/products/202404207-03.webp",
        "images/products/202404207-04.webp",
        "images/products/202404207-05.webp",
        "images/products/202404207-06.webp",
        "images/products/202404207-07.webp",
        "images/products/202404207-08.webp",
        "images/products/202404207-09.webp",
        "images/products/202404207-10.webp",
        "images/products/202404207-11.webp"
      ]
    },
    {
      id: "gamepad-stand",
      title: "Gamepad Stand",
      subtitle: "Подставка для геймпада",
      category: "accessories",
      price: 1990,
      oldPrice: 2999,
      sku: "GN-ACC-002",
      part: "202404210",
      barcode: "460042888815",
      rating: 4.9,
      reviewsCount: 22,
      materials: "Анодированная сталь, фетровые вставки",
      specs: {
        "Артикул": "202404210 (SKU GN-ACC-002)",
        "Штрихкод (EAN13)": "460042888815",
        "Габариты": "19,1 × 6 × 8 см",
        "Вес": "230 г (в коробке 0,26 кг)",
        "Совместимость": "Контроллеры DualSense (PS5), Xbox Wireless Controller, Nintendo Pro",
        "Крепление": "Паз T-Track или отдельная настольная установка",
        "Покрытие": "Матовая износостойкая порошковая краска"
      },
      shortDescr: "Эргономичная подставка для геймпадов PlayStation, Xbox и Nintendo Switch. Фиксирует контроллер под удобным углом.",
      fullDescr: "Держатель для контроллера спроектирован с учетом геометрии современных геймпадов. Фетровые демпферы бережно фиксируют корпус, не допуская люфтов и потертостей.",
      images: [
        "images/products/202404210-01.webp",
        "images/products/202404210-02.webp",
        "images/products/202404210-03.webp",
        "images/products/202404210-04.webp",
        "images/products/202404210-05.webp",
        "images/products/202404210-06.webp"
      ],
      options: {
        variants: ["Xbox / PS5", "Nintendo Switch"]
      },
      optionPrices: {
        "Xbox / PS5": 1990,
        "Nintendo Switch": 1990
      },
      skus: {
        "Xbox / PS5": { sku: "GN-ACC-002", part: "202404210", barcode: "460042888815", price: 1990, oldPrice: 2999, dimensions: "19,1 × 6 × 8 см", image: "images/products/202404210-01.webp", images: ["images/products/202404210-01.webp", "images/products/202404210-02.webp", "images/products/202404210-03.webp", "images/products/202404210-04.webp", "images/products/202404210-05.webp", "images/products/202404210-06.webp"] },
        "Nintendo Switch": { sku: "GN-ACC-002-NS", part: "202404209", barcode: "460042888814", price: 1990, oldPrice: 2999, dimensions: "19,1 × 5,6 × 11,6 см", image: "images/products/202404209-01.webp", images: ["images/products/202404209-01.webp", "images/products/202404209-02.webp", "images/products/202404209-03.webp", "images/products/202404209-04.webp", "images/products/202404209-05.webp", "images/products/202404209-06.webp", "images/products/202404209-07.webp", "images/products/202404209-08.webp", "images/products/202404209-09.webp", "images/products/202404209-10.webp", "images/products/202404209-11.webp"] }
      }
    },
    {
      id: "phone-dock",
      title: "Phone Dock",
      subtitle: "Док-станция для телефона (Сталь / Орех)",
      category: "accessories",
      price: 1490,
      oldPrice: 2999,
      sku: "GN-ACC-003",
      part: "202404208",
      barcode: "460042888811",
      rating: 4.8,
      reviewsCount: 35,
      materials: "Сталь / американский орех, шерстяной фетр, силикон",
      specs: {
        "Артикул": "202404208 (SKU GN-ACC-003)",
        "Штрихкод (EAN13)": "460042888811",
        "Габариты": "14,6 × 4 × 6,1 см",
        "Вес": "170 г (в коробке 0,2 кг)",
        "Совместимость": "iPhone всех поколений (включая Pro Max), Android-смартфоны",
        "Угол наклона": "70 градусов (оптимально для FaceID и видеозвонков)",
        "Крепление": "Нижний направляющий паз Focus Station"
      },
      shortDescr: "Подвесная или настольная док-станция для смартфона. Доступна в матовой стали и массиве ореха.",
      fullDescr: "Закрепляется по центру или сбоку подставки Focus Station (стальная версия) либо устанавливается отдельно на столе (версия из американского ореха). Позволяет считывать уведомления и разблокировать телефон через FaceID во время работы.",
      images: [
        "images/products/202404208-01.webp",
        "images/products/202404208-02.webp",
        "images/products/202404208-03.webp",
        "images/products/202404208-04.webp",
        "images/products/202404208-05.webp",
        "images/products/202404208-06.webp"
      ],
      options: {
        variants: ["Чёрный (сталь)", "Орех (Walnut)"]
      },
      optionPrices: {
        "Чёрный (сталь)": 1490,
        "Орех (Walnut)": 3390
      },
      optionOldPrices: {
        "Чёрный (сталь)": 2999,
        "Орех (Walnut)": 4999
      },
      skus: {
        "Чёрный (сталь)": { sku: "GN-ACC-003", part: "202404208", barcode: "460042888811", price: 1490, oldPrice: 2999, dimensions: "14,6 × 4 × 6,1 см", image: "images/products/202404208-01.webp", images: ["images/products/202404208-01.webp", "images/products/202404208-02.webp", "images/products/202404208-03.webp", "images/products/202404208-04.webp", "images/products/202404208-05.webp", "images/products/202404208-06.webp"] },
        "Орех (Walnut)": { sku: "GN-ACC-003-W", part: "202404220", barcode: "460042888823", price: 3390, oldPrice: 4999, dimensions: "11 × 10,3 × 11 см", image: "images/products/202404220-01.webp", images: ["images/products/202404220-01.webp", "images/products/202404220-02.webp", "images/products/202404220-03.webp", "images/products/202404220-04.webp", "images/products/202404220-05.webp", "images/products/202404220-06.webp", "images/products/202404220-07.webp", "images/products/202404220-08.webp", "images/products/202404220-09.webp"] }
      }
    },
    {
      id: "cable-organizer",
      title: "Cable Organizer Power Strip",
      subtitle: "Органайзер для сетевого фильтра",
      category: "accessories",
      price: 3390,
      oldPrice: 4999,
      sku: "GN-ACC-004",
      part: "202404206",
      barcode: "460042888809",
      rating: 4.9,
      reviewsCount: 28,
      materials: "Конструкционная сталь, порошковое покрытие",
      specs: {
        "Артикул": "202404206 (SKU GN-ACC-004)",
        "Штрихкод (EAN13)": "460042888809",
        "Габариты": "35 × 7,6 × 10,6 см",
        "Вес": "845 г (в коробке 0,9 кг)",
        "Назначение": "Скрытый лоток для сетевого фильтра и блоков питания",
        "Крепление": "Задняя грань Focus Station",
        "Вместимость": "Удлинитель до 6 розеток + блоки питания"
      },
      shortDescr: "Подвесной металлический кабель-менеджер для сетевых фильтров и блоков питания. Никаких проводов на столе.",
      fullDescr: "Скрывает визуальный шум проводов позади подставки. Все блоки питания и излишки кабелей аккуратно укладываются в вентилируемый металлический лоток.",
      images: [
        "images/products/202404206-01.webp",
        "images/products/202404206-02.webp",
        "images/products/202404206-03.webp",
        "images/products/202404206-04.webp",
        "images/products/202404206-05.webp",
        "images/products/202404206-06.webp",
        "images/products/202404206-07.webp",
        "images/products/202404206-08.webp",
        "images/products/202404206-09.webp"
      ]
    },
    {
      id: "laptop-open",
      title: "Laptop Stand Open",
      subtitle: "Держатель ноутбука (открытый экран)",
      category: "accessories",
      price: 2590,
      oldPrice: 4999,
      sku: "GN-ACC-005",
      part: "202404204",
      barcode: "460042888808",
      rating: 4.9,
      reviewsCount: 29,
      materials: "Легированная сталь, защитный фетр",
      specs: {
        "Артикул": "202404204 (SKU GN-ACC-005)",
        "Штрихкод (EAN13)": "460042888808",
        "Габариты": "28,2 × 14,8 × 21,2 см",
        "Вес": "1000 г (в коробке 1,1 кг)",
        "Совместимость": "Ноутбуки 13–17 дюймов любого бренда",
        "Положение": "Открытый экран вровень с монитором",
        "Крепление": "Система T-Track"
      },
      shortDescr: "Поднимает экран ноутбука в одну линию с основным монитором, разгружая шею.",
      fullDescr: "Позволяет комфортно работать с двумя экранами. Устанавливается в боковой паз подставки Focus Station.",
      images: [
        "images/products/202404204-01.webp",
        "images/products/202404204-02.webp",
        "images/products/202404204-03.webp",
        "images/products/202404204-04.webp",
        "images/products/202404204-05.webp",
        "images/products/202404204-06.webp",
        "images/products/202404204-07.webp",
        "images/products/202404204-08.webp",
        "images/products/202404204-09.webp",
        "images/products/202404204-10.webp",
        "images/products/202404204-11.webp",
        "images/products/202404204-12.webp",
        "images/products/202404204-13.webp",
        "images/products/202404204-14.webp",
        "images/products/202404204-15.webp",
        "images/products/202404204-16.webp"
      ]
    },
    {
      id: "laptop-closed",
      title: "Laptop Stand Closed",
      subtitle: "Вертикальный держатель ноутбука",
      category: "accessories",
      price: 2990,
      oldPrice: 4999,
      sku: "GN-ACC-006",
      part: "202404203",
      barcode: "460042888807",
      rating: 4.9,
      reviewsCount: 19,
      materials: "Легированная сталь, фетровый защитный слот",
      specs: {
        "Артикул": "202404203 (SKU GN-ACC-006)",
        "Штрихкод (EAN13)": "460042888807",
        "Габариты": "18,8 × 8,4 × 13,9 см",
        "Вес": "645 г (в коробке 0,7 кг)",
        "Совместимость": "MacBook Pro / Air, любые ноутбуки толщиной до 22 мм",
        "Назначение": "Вертикальное хранение в закрытом виде (режим Clamshell)",
        "Крепление": "Система T-Track"
      },
      shortDescr: "Вертикальный фиксатор закрытого ноутбука. Освобождает максимум места на столе.",
      fullDescr: "Специальный карман с мягким фетровым ложем удерживает ноутбук вертикально. Идеально для работы с внешним монитором.",
      images: [
        "images/products/202404203-01.webp",
        "images/products/202404203-02.webp",
        "images/products/202404203-03.webp",
        "images/products/202404203-04.webp",
        "images/products/202404203-05.webp",
        "images/products/202404203-06.webp",
        "images/products/202404203-07.webp",
        "images/products/202404203-08.webp",
        "images/products/202404203-09.webp"
      ]
    },
    {
      id: "mac-shelf",
      title: "Mac Studio / Mini Shelf",
      subtitle: "Подвесная полка под системный блок",
      category: "accessories",
      price: 3390,
      oldPrice: 4999,
      sku: "GN-ACC-007",
      part: "202404217",
      barcode: "460042888818",
      rating: 5.0,
      reviewsCount: 16,
      materials: "Сталь с вентиляционной перфорацией, фетр",
      specs: {
        "Артикул": "202404217 (SKU GN-ACC-007)",
        "Штрихкод (EAN13)": "460042888818",
        "Габариты": "20,6 × 7 × 20 см",
        "Вес": "670 г (в коробке 0,7 кг)",
        "Совместимость": "Apple Mac Studio, Mac mini (M1/M2/M3/M4)",
        "Охлаждение": "Сквозная перфорация дна для отвода тепла",
        "Защита": "Мягкие фетровые прокладки"
      },
      shortDescr: "Подвешивает Mac Studio или Mac mini под полку Focus Station. Полное освобождение стола.",
      fullDescr: "Специальная инженерная полка подвешивает ваш Mac снизу основания, сохраняя идеальную циркуляцию воздуха и свободный доступ к разъёмам.",
      images: [
        "images/products/202404217-01.webp",
        "images/products/202404217-02.webp",
        "images/products/202404217-03.webp",
        "images/products/202404217-04.webp",
        "images/products/202404217-05.webp",
        "images/products/202404217-06.webp",
        "images/products/202404217-07.webp",
        "images/products/202404217-08.webp",
        "images/products/202404217-09.webp"
      ]
    },
    {
      id: "u-shelf",
      title: "U-Shelf",
      subtitle: "Подвесная полка",
      category: "accessories",
      price: 3290,
      oldPrice: 4999,
      sku: "GN-ACC-008",
      part: "202404219",
      barcode: "460042888819",
      rating: 4.9,
      reviewsCount: 18,
      materials: "Высокопрочная сталь, порошковое покрытие",
      specs: {
        "Артикул": "202404219 (SKU GN-ACC-008)",
        "Штрихкод (EAN13)": "460042888819",
        "Габариты техники": "до 19,5 × 4 × 19,5 см",
        "Вес": "570 г (в коробке 0,6 кг)",
        "Крепление": "Система T-Track подставки Focus Station",
        "Цвет": "Глубокий чёрный матовый",
        "Назначение": "Размещение периферии, аудиокарт, хабов, консолей и девайсов"
      },
      shortDescr: "Подвесной кронштейн-полка для размещения вспомогательной техники и девайсов.",
      fullDescr: "Кронштейн-полка для размещения техники габаритом до 19,5 × 4 × 19,5 см. Крепится к любой модели подставки GEEK NOOK Focus Station, регулируется под удобное положение. Сделан из прочного металла — долговечный и надёжный.",
      images: [
        "images/products/202404219-01.webp",
        "images/products/202404219-02.webp",
        "images/products/202404219-03.webp",
        "images/products/202404219-04.webp",
        "images/products/202404219-05.webp",
        "images/products/202404219-06.webp",
        "images/products/202404219-07.webp",
        "images/products/202404219-08.webp",
        "images/products/202404219-09.webp"
      ]
    },
    {
      id: "shelf-45",
      title: "Bracket Shelf 45",
      subtitle: "Подвесная полка 45 см",
      category: "accessories",
      price: 5990,
      oldPrice: 6999,
      sku: "GN-ACC-009",
      part: "202404214",
      barcode: "460042888820",
      rating: 5.0,
      reviewsCount: 12,
      materials: "Конструкционная сталь, матовое порошковое покрытие",
      specs: {
        "Артикул": "202404214 (SKU GN-ACC-009)",
        "Штрихкод (EAN13)": "460042888820",
        "Габариты": "45 × 3,7 × 23,6 см",
        "Вес": "1150 г",
        "Крепление": "Система T-Track"
      },
      shortDescr: "Широкая металлическая полка 45 см для размещения аудиоинтерфейсов, планшетов и документов.",
      fullDescr: "Прочная стальная полка подвешивается под столешницу подставки Focus Station, организуя второй ярус хранения.",
      images: [
        "images/products/202404214-01.webp",
        "images/products/202404214-02.webp",
        "images/products/202404214-03.webp",
        "images/products/202404214-04.webp",
        "images/products/202404214-05.webp",
        "images/products/202404214-06.webp",
        "images/products/202404214-07.webp",
        "images/products/202404214-08.webp",
        "images/products/202404214-09.webp"
      ]
    },
    {
      id: "switch-stand",
      title: "Switch Console Stand",
      subtitle: "Кронштейн для Nintendo Switch",
      category: "accessories",
      price: 1990,
      oldPrice: 4999,
      sku: "GN-ACC-010",
      part: "202404218",
      barcode: "460042888821",
      rating: 4.9,
      reviewsCount: 9,
      materials: "Анодированная сталь, защитный фетр",
      specs: {
        "Артикул": "202404218 (SKU GN-ACC-010)",
        "Штрихкод (EAN13)": "460042888821",
        "Габариты": "20 × 7,6 × 17,4 см",
        "Вес": "620 г",
        "Крепление": "Система T-Track"
      },
      shortDescr: "Специальный кронштейн для консоли Nintendo Switch OLED / V2 с фетровой защитой.",
      fullDescr: "Надежно фиксирует игровую консоль под рукой, сохраняя свободное пространство стола.",
      images: [
        "images/products/202404218-01.webp",
        "images/products/202404218-02.webp",
        "images/products/202404218-03.webp",
        "images/products/202404218-04.webp",
        "images/products/202404218-05.webp",
        "images/products/202404218-06.webp",
        "images/products/202404218-07.webp",
        "images/products/202404218-08.webp",
        "images/products/202404218-09.webp",
        "images/products/202404218-10.webp",
        "images/products/202404218-11.webp"
      ]
    },
    {
      id: "cable-organizer-mini",
      title: "Cable Manager Mini",
      subtitle: "Компактный держатель кабелей",
      category: "accessories",
      price: 990,
      oldPrice: 1999,
      sku: "GN-ACC-011",
      part: "202404213",
      barcode: "460042888822",
      rating: 4.9,
      reviewsCount: 31,
      materials: "Анодированная сталь",
      specs: {
        "Артикул": "202404213 (SKU GN-ACC-011)",
        "Штрихкод (EAN13)": "460042888822",
        "Габариты": "4 × 2,7 × 5 см",
        "Вес": "85 г",
        "Крепление": "Паз T-Track"
      },
      shortDescr: "Миниатюрный клипс-органайзер для точечной фиксации проводов зарядки и периферии.",
      fullDescr: "Удерживает кабели в направляющем пазе, предотвращая их соскальзывание со стола.",
      images: [
        "images/products/202404213-01.webp",
        "images/products/202404213-02.webp",
        "images/products/202404213-03.webp",
        "images/products/202404213-04.webp",
        "images/products/202404213-05.webp",
        "images/products/202404213-06.webp",
        "images/products/202404213-07.webp",
        "images/products/202404213-08.webp"
      ]
    }
  ],

  // --- 3. КОВРИКИ ---
  mats: [
    {
      id: "desk-mat-light",
      title: "Desk Mat Light",
      subtitle: "Коврик для рабочего стола светлый",
      category: "mats",
      price: 1190,
      oldPrice: 1499,
      sku: "GN-MAT-001",
      part: "20240408",
      barcode: "460040420208",
      rating: 4.8,
      reviewsCount: 31,
      materials: "Натуральный войлок 4 мм, противоскользящая силиконовая основа",
      specs: {
        "Артикул": "20240408 (SKU GN-MAT-001)",
        "Штрихкод (EAN13)": "460040420208",
        "Размер": "80 × 40 см (или 100 × 50 см, 120 × 60 см)",
        "Толщина": "4 мм",
        "Цвет": "Светло-серый меланж",
        "Основание": "Силиконовые микроточки против скольжения"
      },
      shortDescr: "Светло-серый шерстяной войлок. Акустический комфорт, глухой приятный звук клавиатуры и тепло для рук.",
      fullDescr: "Плотный прессованный фетр гасит паразитные резонансы при быстрой печати, согревает запястья в прохладной комнате и защищает столешницу.",
      images: [
        "images/products/20240408-01.webp",
        "images/products/20240408-spec-80x40.webp",
        "images/products/20240408-02.webp",
        "images/products/20240408-03.webp",
        "images/products/20240408-04.webp",
        "images/products/20240408-05.webp",
        "images/products/20240408-06.webp",
        "images/products/20240408-07.webp",
        "images/products/20240408-08.webp",
        "images/products/20240408-09.webp",
        "images/products/mats-common-box.webp",
        "images/products/mats-common-unbox.webp"
      ],
      options: {
        sizes: ["80 × 40 см", "100 × 50 см", "120 × 60 см"]
      },
      optionPrices: {
        "80 × 40 см": 1190,
        "100 × 50 см": 1490,
        "120 × 60 см": 1690
      },
      optionOldPrices: {
        "80 × 40 см": 1499,
        "100 × 50 см": 2499,
        "120 × 60 см": 2999
      },
      skus: {
        "80 × 40 см": { sku: "GN-MAT-001-S", part: "20240408", barcode: "460040420208", price: 1190, oldPrice: 1499, dimensions: "80 × 40 см", image: "images/products/20240408-01.webp", images: ["images/products/20240408-01.webp", "images/products/20240408-spec-80x40.webp", "images/products/20240408-02.webp", "images/products/20240408-03.webp", "images/products/20240408-04.webp", "images/products/20240408-05.webp", "images/products/mats-common-box.webp"] },
        "100 × 50 см": { sku: "GN-MAT-001-M", part: "20240410", barcode: "460040420210", price: 1490, oldPrice: 2499, dimensions: "100 × 50 см", image: "images/products/20240408-01.webp", images: ["images/products/20240408-01.webp", "images/products/20240410-spec-100x50.webp", "images/products/20240408-08.webp", "images/products/20240408-02.webp", "images/products/20240408-06.webp", "images/products/mats-common-unbox.webp"] },
        "120 × 60 см": { sku: "GN-MAT-001-L", part: "20240411", barcode: "460040420211", price: 1690, oldPrice: 2999, dimensions: "120 × 60 см", image: "images/products/20240408-01.webp", images: ["images/products/20240408-01.webp", "images/products/20240411-spec-120x60.webp", "images/products/20240408-09.webp", "images/products/20240408-06.webp", "images/products/20240408-07.webp", "images/products/mats-common-boxes.webp"] }
      }
    },
    {
      id: "desk-mat-dark",
      title: "Desk Mat Dark",
      subtitle: "Коврик для рабочего стола тёмный",
      category: "mats",
      price: 1190,
      oldPrice: 1499,
      sku: "GN-MAT-002",
      part: "20240404",
      barcode: "460040420204",
      rating: 5.0,
      reviewsCount: 45,
      materials: "Акустический шерстяной фетр, силикон",
      specs: {
        "Артикул": "20240404 (SKU GN-MAT-002)",
        "Штрихкод (EAN13)": "460040420204",
        "Размер": "80 × 40 см (или 100 × 50 см, 120 × 60 см)",
        "Толщина": "4 мм",
        "Цвет": "Глубокий графит / тёмно-серый",
        "Кромка": "Лазерная запайка торцов без распушивания"
      },
      shortDescr: "Классический тёмный графитовый коврик. Прекрасно гармонирует с чёрными девайсами и тёмным деревом.",
      fullDescr: "Самый практичный коврик для темных сетапов. Высокая плотность фетра обеспечивает плавное и четкое скольжение мыши.",
      images: [
        "images/products/20240404-01.webp",
        "images/products/20240404-spec-80x40.webp",
        "images/products/20240404-02.webp",
        "images/products/20240404-03.webp",
        "images/products/20240404-04.webp",
        "images/products/mats-common-box.webp",
        "images/products/mats-common-unbox.webp"
      ],
      options: {
        sizes: ["80 × 40 см", "100 × 50 см", "120 × 60 см"]
      },
      optionPrices: {
        "80 × 40 см": 1190,
        "100 × 50 см": 1490,
        "120 × 60 см": 1690
      },
      optionOldPrices: {
        "80 × 40 см": 1499,
        "100 × 50 см": 2499,
        "120 × 60 см": 2999
      },
      skus: {
        "80 × 40 см": { sku: "GN-MAT-002-S", part: "20240404", barcode: "460040420204", price: 1190, oldPrice: 1499, dimensions: "80 × 40 см", image: "images/products/20240404-01.webp", images: ["images/products/20240404-01.webp", "images/products/20240404-spec-80x40.webp", "images/products/20240404-02.webp", "images/products/20240404-03.webp", "images/products/mats-common-box.webp"] },
        "100 × 50 см": { sku: "GN-MAT-002-M", part: "20240406", barcode: "460040420206", price: 1490, oldPrice: 2499, dimensions: "100 × 50 см", image: "images/products/20240404-01.webp", images: ["images/products/20240404-01.webp", "images/products/20240406-spec-100x50.webp", "images/products/20240404-02.webp", "images/products/20240404-04.webp", "images/products/mats-common-unbox.webp"] },
        "120 × 60 см": { sku: "GN-MAT-002-L", part: "20240407", barcode: "460040420207", price: 1690, oldPrice: 2999, dimensions: "120 × 60 см", image: "images/products/20240404-01.webp", images: ["images/products/20240404-01.webp", "images/products/20240407-spec-120x60.webp", "images/products/20240404-03.webp", "images/products/20240404-04.webp", "images/products/mats-common-boxes.webp"] }
      }
    },
    {
      id: "desk-mat-xl",
      title: "Desk Mat XL",
      subtitle: "Увеличенный коврик 120×60 см",
      category: "mats",
      price: 2999,
      oldPrice: 2999,
      sku: "GN-MAT-003",
      part: "20240403",
      barcode: "460040420203",
      rating: 4.9,
      reviewsCount: 39,
      materials: "Плотный войлок 4 мм, силиконовый грип",
      specs: {
        "Артикул": "20240403 (SKU GN-MAT-003)",
        "Штрихкод (EAN13)": "460040420203",
        "Размер": "120 × 60 см (XL)",
        "Толщина": "4 мм",
        "Цвет": "Антрацит меланж",
        "Зонирование": "Клавиатура + мышь + трекпад + планшет"
      },
      shortDescr: "Большой коврик для полной организации рабочей зоны. Вмещает полноразмерную клавиатуру и мышь с широким размахом.",
      fullDescr: "Формат XL покрывает всё ключевое пространство перед монитором. Руки полностью лежат на приятном материале, не касаясь холодного стола.",
      images: [
        "images/products/20240403-01.webp",
        "images/products/20240403-spec-120x60.webp",
        "images/products/20240403-02.webp",
        "images/products/20240403-03.webp",
        "images/products/20240403-04.webp",
        "images/products/20240403-05.webp",
        "images/products/20240403-06.webp",
        "images/products/mats-common-box.webp",
        "images/products/mats-common-unbox.webp"
      ],
      options: {
        sizes: ["120 × 60 см", "100 × 50 см", "80 × 40 см"]
      },
      optionPrices: {
        "120 × 60 см": 2999,
        "100 × 50 см": 1490,
        "80 × 40 см": 1190
      },
      optionOldPrices: {
        "120 × 60 см": 2999,
        "100 × 50 см": 2499,
        "80 × 40 см": 1499
      },
      skus: {
        "120 × 60 см": { sku: "GN-MAT-003", part: "20240403", barcode: "460040420203", price: 2999, oldPrice: 2999, dimensions: "120 × 60 см", image: "images/products/20240403-01.webp", images: ["images/products/20240403-01.webp", "images/products/20240403-spec-120x60.webp", "images/products/20240403-03.webp", "images/products/20240403-02.webp", "images/products/20240403-06.webp", "images/products/mats-common-boxes.webp"] },
        "100 × 50 см": { sku: "GN-MAT-003-M", part: "20240402", barcode: "460040420202", price: 1490, oldPrice: 2499, dimensions: "100 × 50 см", image: "images/products/20240403-01.webp", images: ["images/products/20240403-01.webp", "images/products/20240402-spec-100x50.webp", "images/products/20240403-04.webp", "images/products/20240403-02.webp", "images/products/mats-common-unbox.webp"] },
        "80 × 40 см": { sku: "GN-MAT-003-S", part: "20240400", barcode: "460040420200", price: 1190, oldPrice: 1499, dimensions: "80 × 40 см", image: "images/products/20240403-01.webp", images: ["images/products/20240403-01.webp", "images/products/20240400-spec-80x40.webp", "images/products/20240403-05.webp", "images/products/20240403-02.webp", "images/products/mats-common-box.webp"] }
      }
    },
    {
      id: "desk-mat-double",
      title: "Desk Mat Double",
      subtitle: "Двусторонний коврик (фетр + экокожа)",
      category: "mats",
      price: 2000,
      oldPrice: 2990,
      sku: "GN-MAT-004",
      part: "20240417",
      barcode: "460040420217",
      rating: 4.9,
      reviewsCount: 18,
      materials: "Комбинация шерстяного фетра и экокожи премиум-класса",
      specs: {
        "Артикул": "20240417 (SKU GN-MAT-004)",
        "Штрихкод (EAN13)": "460040420217",
        "Размер": "90 × 45 см",
        "Сторона 1": "Натуральный серый шерстяной фетр",
        "Сторона 2": "Гладкая матовая экокожа с влагозащитой",
        "Прошивка": "Усиленный периметр шелковой нитью"
      },
      shortDescr: "Универсальный двусторонний коврик: уютный фетр с одной стороны и влагостойкая кожа с другой.",
      fullDescr: "Меняйте настроение стола за одну секунду. Фетровая сторона идеальна для печати и комфорта, кожаная — для быстрого скольжения и лёгкой очистки от кофе.",
      images: [
        "images/products/mats-common-layers.webp",
        "images/products/20240403-02.webp",
        "images/products/mats-common-unbox.webp",
        "images/products/mats-common-box.webp",
        "images/products/mats-common-collage.webp"
      ],
      options: {
        sizes: ["90 × 45 см", "80 × 40 см"]
      },
      skus: {
        "90 × 45 см": { sku: "GN-MAT-004", part: "20240417", barcode: "460040420217", dimensions: "90 × 45 см", image: "images/products/mats-common-layers.webp" },
        "80 × 40 см": { sku: "GN-MAT-004-S", part: "20240416", barcode: "460040420216", dimensions: "80 × 40 см", image: "images/products/mats-common-layers.webp" },
        "85 × 40 см": { sku: "GN-MAT-004-S", part: "20240416", barcode: "460040420216", dimensions: "80 × 40 см", image: "images/products/mats-common-layers.webp" }
      }
    }
  ],

  // --- 4. ПРЕИМУЩЕСТВА (6 колонок на темном фоне) ---
  advantages: [
    {
      icon: "cnc",
      title: "Сталь",
      descr: "Прочная конструкция из стали с защитным покрытием."
    },
    {
      icon: "wood",
      title: "Дерево",
      descr: "Натуральный шпон ореха. Тёплый и приятный на ощупь."
    },
    {
      icon: "felt",
      title: "Фетр",
      descr: "Плотный фетр защищает устройства и поверхность от царапин."
    },
    {
      icon: "track",
      title: "Точность",
      descr: "Идеальная геометрия и внимание к каждой детали."
    },
    {
      icon: "warranty",
      title: "Надёжность",
      descr: "Созданы для ежедневного использования на годы."
    },
    {
      icon: "ruler",
      title: "Минимализм",
      descr: "Чистый дизайн, который не перегружает пространство."
    }
  ],

  // --- 5. ПРОИЗВОДСТВО (Манифест + 3 фото цеха в ряд) ---
  production: {
    title: "ПРОИЗВОДСТВО",
    lead: "Мы подходим к производству с ответственностью и заботой о каждом клиенте, тщательно контролируя все этапы изготовления.",
    descr: "Современные технологии, качественные материалы и внимание к деталям позволяют создавать надёжные решения для любых задач.",
    photos: [
      {
        src: "images/tild6634-3865-4138-b035-306136313762___dsc2944.jpg",
        caption: "ЧПУ-фрезеровка направляющего паза T-Track и гравировка логотипа"
      },
      {
        src: "images/tild6233-6461-4435-a232-613034643330___dsc3024.jpg",
        caption: "Фрезеровка кромок и снятие радиусной фаски по углам полки"
      },
      {
        src: "images/tild3662-6661-4163-a436-623936386366___dsc4074.jpg",
        caption: "Покраска полки в камере с сохранением открытых пор дерева"
      }
    ]
  },

  // --- 6. РАБОЧИЕ МЕСТА НАШИХ КЛИЕНТОВ (Реальные отзывы и фото) ---
  clientSetups: [
    {
      src: "images/products/20240403-06.webp",
      title: "Станция разработки с двумя экранами",
      tag: "Focus Station + Кронштейн ноутбука",
      author: "Константин Мельников",
      role: "Senior Go Developer",
      rating: 5.0,
      text: "База 116 см и наклонный держатель ноутбука поставили оба экрана в одну линию взгляда. Шея перестала уставать уже в первую неделю, а место под подставкой осталось свободным для блокнота и клавиатуры."
    },
    {
      src: "images/products/20240403-03.webp",
      title: "Тёмный минималистичный сетап",
      tag: "Mac Studio + Войлочный коврик XL",
      author: "Алексей Романов",
      role: "Lead Product Designer",
      rating: 5.0,
      text: "Плотный акустический войлок гасит шум клавиш и визуально объединяет рабочую зону. Все устройства и периферия встали на свои места без лишнего визуального шума."
    },
    {
      src: "images/products/20240404-04.webp",
      title: "Гибридное место с iPad и MacBook",
      tag: "Focus Station Орех + Desk Mat Dark",
      author: "Екатерина Волкова",
      role: "Архитектор-урбанист",
      rating: 5.0,
      text: "Светлый стол, натуральный орех и тёмный фетровый коврик идеально сбалансировали рабочее место. Планшет для эскизов всегда под рукой, а ноутбук аккуратно убран под полку."
    },
    {
      src: "images/products/20240408-08.webp",
      title: "Чистый сканди-стол без визуального шума",
      tag: "Desk Mat Light + Настольная организация",
      author: "Илья Соколов",
      role: "Staff Frontend Engineer",
      rating: 5.0,
      text: "Светло-серый войлок 4 мм даёт мягкую опору для запястий и отлично сочетается с деревянными лотками для мелочей. Каждая вещь на своём месте, ничего не катается по столешнице."
    },
    {
      src: "images/products/202404207-11.webp",
      title: "Рабочий и игровой узел в чёрном",
      tag: "Focus Station Black + Держатель наушников",
      author: "Даниил Морозов",
      role: "3D Motion Artist",
      rating: 5.0,
      text: "Полноразмерные наушники и геймпад больше не занимают место перед клавиатурой — всё висит сбоку в пазу T-Track без единого люфта."
    },
    {
      src: "images/products/202404202-12.webp",
      title: "Творческая аудио-станция",
      tag: "Focus Station Орех 116 см + Док-станция",
      author: "Михаил Савельев",
      role: "Sound Producer & Composer",
      rating: 5.0,
      text: "Натуральный американский орех выглядит благородно и дорого, а док-станция держит iPhone прямо в зоне взгляда. Лучшая инвестиция в рабочий комфорт."
    }
  ],

  // --- 7. ГАЛЕРЕЯ (6 эстетичных фото деталей) ---
  gallery: [
    {
      src: "images/products/202404207-04.webp",
      title: "Кронштейн для наушников",
      subtitle: "Матовая сталь и защитный фетр"
    },
    {
      src: "images/products/202404201-07.webp",
      title: "Шпон американского ореха",
      subtitle: "Глубокая натуральная текстура"
    },
    {
      src: "images/products/202404220-08.webp",
      title: "Док-станция MagSafe из ореха",
      subtitle: "Надёжная фиксация и свободный стол"
    },
    {
      src: "images/products/202404201-11.webp",
      title: "Фирменная гравировка и фрезеровка",
      subtitle: "Паз T-Track с обратной стороны полки"
    },
    {
      src: "images/products/202404203-07.webp",
      title: "Вертикальный кронштейн ноутбука",
      subtitle: "Экономия пространства и паз T-Track"
    },
    {
      src: "images/products/202404214-08.webp",
      title: "Подвесная полка Shelf 45",
      subtitle: "Хранение планшета, тетрадей и хабов"
    }
  ],

  // --- 8. О GEEK NOOK (Манифест + фото ЧПУ + 4 бейджа) ---
  about: {
    title: "О GEEK NOOK",
    photo: "images/tild6634-3865-4138-b035-306136313762___dsc2944.jpg",
    paragraphs: [
      "Мы создаём инженерные аксессуары, которые превращают рабочий стол в единую организованную систему.",
      "Каждый продукт решает конкретную задачу: освобождает поле пространства, защищает ваши устройства и помогает сосредоточиться на главном.",
      "Мы используем металл, натуральное дерево и фетр премиального качества. Тщательно продумываем конструкцию и производим с вниманием к каждой детали."
    ],
    badges: [
      { icon: "russia", title: "Разработка в России" },
      { icon: "design", title: "Продуманный дизайн" },
      { icon: "materials", title: "Премиальные материалы" },
      { icon: "quality", title: "Контроль качества" }
    ]
  },

  // --- КОНФИГУРАТОР FOCUS STATION ---
  configurator: {
    finishes: [
      { id: "black", name: "Чёрное дерево", subtitle: "Глубокий тёмный тон", hex: "#1c1d22", img: "images/products/202404205-01.webp", priceDelta: 0 },
      { id: "oak", name: "Натуральный дуб", subtitle: "Светлый сканди-уют", hex: "#d8be9b", img: "images/products/2024042003-01.webp", priceDelta: 0 },
      { id: "walnut", name: "Американский орех", subtitle: "Благородный шоколад", hex: "#684832", img: "images/products/202404201-01.webp", priceDelta: 0 }
    ],
    lengths: [
      { id: "85", title: "85 см (Компакт)", descr: "Габариты 85 × 9 × 23 см • Для 1 монитора до 34\"", priceBase: 9990, dimensions: "85 × 9 × 23 см" },
      { id: "116", title: "116 см (Простор)", descr: "Габариты 116 × 9 × 23 см • Для 2 мониторов или экрана + ноутбук", priceBase: 11990, dimensions: "116 × 9 × 23 см" }
    ],
    addons: [
      { id: "addon-laptop", name: "Кронштейн для ноутбука (открытый)", price: 2590, img: "images/products/202404204-01.webp" },
      { id: "addon-headphones", name: "Стойка для наушников с фетром", price: 1990, img: "images/products/202404207-01.webp" },
      { id: "addon-gamepad", name: "Подставка для геймпада PS5 / Xbox", price: 1990, img: "images/products/202404210-01.webp" },
      { id: "addon-phone", name: "Док-станция для смартфона", price: 1490, img: "images/products/202404208-01.webp" },
      { id: "addon-mac", name: "Подвесная полка Mac Studio / Mini", price: 3390, img: "images/products/202404217-01.webp" },
      { id: "addon-cable", name: "Кабель-органайзер Power Strip", price: 3390, img: "images/products/202404206-01.webp" },
      { id: "addon-mat", name: "Войлочный коврик Desk Mat XL", price: 2999, img: "images/products/20240403-01.webp" }
    ]
  },

  // --- B2B КОРПОРАТИВНЫЙ КОНФИГУРАТОР ---
  b2b: {
    tiers: [
      {
        id: "startup",
        name: "Startup Pack",
        subtitle: "Базовый эргономичный минимум для IT-команд",
        minPlaces: 5,
        maxPlaces: 10,
        discountPercent: 10,
        itemsPerPlace: [
          { name: "Focus Station 85 (Массив дуба/ореха)", price: 9990 },
          { name: "Держатель ноутбука Laptop Stand Closed", price: 2990 }
        ],
        badge: "Скидка 10%"
      },
      {
        id: "growth",
        name: "Growth Team",
        subtitle: "Оптимальный сетап для продуктовой разработки",
        minPlaces: 11,
        maxPlaces: 25,
        discountPercent: 15,
        itemsPerPlace: [
          { name: "Focus Station 85 / 116 (Дуб / Орех)", price: 10990 },
          { name: "Держатель ноутбука Laptop Stand Open", price: 2590 },
          { name: "Кронштейн для наушников Headphone Stand", price: 1990 }
        ],
        badge: "Хит • Скидка 15%"
      },
      {
        id: "enterprise",
        name: "Enterprise Pro Suite",
        subtitle: "Максимальный комфорт для ведущих инженеров и дизайнеров",
        minPlaces: 26,
        maxPlaces: 50,
        discountPercent: 20,
        itemsPerPlace: [
          { name: "Focus Station 116 (Американский орех)", price: 11990 },
          { name: "Держатель ноутбука Laptop Stand Open", price: 2590 },
          { name: "Кронштейн для наушников Headphone Stand", price: 1990 },
          { name: "Коврик для стола Desk Mat XL (120×60 см)", price: 2999 },
          { name: "Кабель-органайзер Power Strip", price: 3390 }
        ],
        badge: "Скидка 20%"
      },
      {
        id: "custom",
        name: "Custom Flagship Office",
        subtitle: "Индивидуальный спецпроект под дизайн-код офиса",
        minPlaces: 51,
        maxPlaces: 200,
        discountPercent: 25,
        itemsPerPlace: [
          { name: "Focus Station Custom 116 (Премиум орех/ясень)", price: 11990 },
          { name: "Полный комплект навесных модулей T-Track (4 шт.)", price: 9000 },
          { name: "Натуральный кожаный коврик Desk Mat Pro", price: 2999 }
        ],
        badge: "VIP • Скидка 25%"
      }
    ],
    brandingPricePerPlace: 600,
    matBrandingPricePerPlace: 400
  },

  // --- ПОЛНЫЕ СТАТЬИ ЖУРНАЛА ДЛЯ ПОП-АПА ---
  articles: [
    {
      id: "workspace-productivity",
      title: "Как изменение рабочего пространства может повлиять на работоспособность?",
      readTime: "6–7 минут",
      image: "images/products/20240403-04.webp",
      preview: "Разбираем, как организация рабочего стола влияет на концентрацию, продуктивность и комфорт, почему мозг реагирует на беспорядок и какие простые изменения помогут работать легче каждый день.",
      content: `
        <p class="article-lead">В этой статье вы узнаете, как рабочее место влияет на продуктивность, почему мозг реагирует на беспорядок и какие простые изменения помогут работать с большим комфортом каждый день.</p>

        <h3>Вы замечали, что иногда работать невозможно?</h3>
        <p>Открываете ноутбук. До дедлайна осталось совсем немного. В голове уже есть план действий, но спустя несколько минут ловите себя на том, что снова отвлеклись.</p>
        <p>Телефон лежит рядом. Провода переплелись между собой. Кружка занимает половину свободного места. Чтобы найти флешку или блокнот, приходится перебирать весь стол. Кажется, что проблема в отсутствии мотивации. Но очень часто причина намного проще — <strong>ваше рабочее пространство постоянно отвлекает мозг</strong>.</p>
        <p>Исследования показывают, что окружающая среда напрямую влияет на концентрацию внимания, скорость принятия решений и уровень усталости. Поэтому организация рабочего места — это не вопрос эстетики, а один из инструментов продуктивности.</p>

        <div class="article-callout">
          <h4>Главный принцип:</h4>
          <p>Всё, что находится в поле периферического зрения и не относится к текущей задаче — ворует оперативную память вашего мозга.</p>
        </div>

        <h3>Почему беспорядок заставляет нас работать хуже</h3>
        <p>Наш мозг постоянно анализирует окружающую информацию. Даже если вам кажется, что вы не обращаете внимания на кружку, лежащие документы или спутанные кабели, мозг все равно обрабатывает эти объекты.</p>
        <p>Каждый лишний предмет становится дополнительным источником информации. В результате:</p>
        <ul>
          <li><strong>Внимание рассеивается</strong> — когнитивные ресурсы уходят на фильтрацию зрительного шума;</li>
          <li><strong>Становится сложнее концентрироваться</strong> на сложных задачах и коде;</li>
          <li><strong>Появляется ощущение перегруженности</strong> ещё до середины рабочего дня;</li>
          <li><strong>Возрастает утомляемость</strong> зрительного анализатора.</li>
        </ul>

        <h3>Почему красивое рабочее место мотивирует</h3>
        <p>Человек намного охотнее возвращается туда, где ему приятно находиться. Поэтому дизайнеры интерьеров уделяют большое внимание не только функциональности, но и визуальному восприятию пространства:</p>
        <ul>
          <li><strong>Чистый стол создает ощущение контроля</strong> над текущими процессами и делами.</li>
          <li><strong>Организованное пространство снижает фоновый стресс</strong> при горящих дедлайнах.</li>
          <li><strong>А качественные тактильные аксессуары</strong> (натуральное дерево, сталь, войлок) делают сам процесс работы более приятным.</li>
        </ul>

        <h3>Достаточно начать с нескольких простых вещей:</h3>
        <ol>
          <li><strong>Убрать лишние предметы:</strong> Оставьте на столе только то, что используете прямо сейчас.</li>
          <li><strong>Организовать хранение мелочей:</strong> Подвесьте наушники и геймпад, уберите зарядки под стойку.</li>
          <li><strong>Спрятать кабели:</strong> Кабель-менеджмент освобождает ноги и убирает визуальные «сопли» из проводов.</li>
          <li><strong>Освободить пространство перед клавиатурой:</strong> Добавьте большой войлочный коврик, дающий свободу рукам.</li>
          <li><strong>Добавить правильное освещение:</strong> Направленный свет без бликов на экране монитора.</li>
        </ol>

        <h3>Что вы получите в итоге</h3>
        <p>После грамотной организации рабочего пространства большинство людей замечают:</p>
        <ul>
          <li>Легче сосредоточиться на сложных аналитических задачах;</li>
          <li>Меньше устает спина и шея благодаря правильному положению монитора;</li>
          <li>Появляется внутреннее желание поддерживать порядок автоматически;</li>
          <li>Рабочий день проходит значительно спокойнее и результативнее.</li>
        </ul>
      `
    },
    {
      id: "minimalist-desk-essentials",
      title: "Минималистичный рабочий стол: что действительно стоит купить?",
      readTime: "4 минуты",
      image: "images/products/20240408-06.webp",
      preview: "Собрали аксессуары, которые действительно делают рабочее место комфортнее и помогают сосредоточиться на работе, без бесполезных безделушек.",
      content: `
        <p class="article-lead">Минимализм — это не стерильная пустота, а осознанная концентрация на предметах, приносящих максимальную пользу. Когда вы организуете стол для ежедневной 8-часовой работы, каждый элемент должен работать на ваш комфорт.</p>

        <h3>1. Подставка под монитор (Desk Shelf)</h3>
        <p>Это фундамент любого функционального стола. Обычная подставка занимает много места на столешнице, тогда как модульная полка-подставка вроде <strong>GeekNook Focus Station</strong> создаёт два полноценных уровня пространства:</p>
        <ul>
          <li><strong>Верхний уровень:</strong> Поднимает монитор строго на линию глаз, избавляя от сутулости.</li>
          <li><strong>Нижний уровень:</strong> Пространство под полкой, куда одним движением убирается клавиатура.</li>
          <li><strong>Модульная направляющая:</strong> Инженерный паз T-Track позволяет вешать аксессуары по бокам, не занимая ни миллиметра столешницы.</li>
        </ul>

        <h3>2. Плотный войлочный коврик увеличенного формата</h3>
        <p>Пластиковые или дешевые тканевые коврики быстро стираются и скользят. Натуральный прессованный шерстяной фетр на силиконовой подложке решает сразу 3 задачи:</p>
        <ul>
          <li><strong>Акустический комфорт:</strong> Снижает стук клавиш механической клавиатуры.</li>
          <li><strong>Тактильное тепло:</strong> Защищает запястья от соприкосновения с холодной столешницей.</li>
          <li><strong>Визуальное зонирование:</strong> Объединяет клавиатуру и мышь в строгую композицию.</li>
        </ul>

        <h3>3. Подвесы для ноутбука и системного блока</h3>
        <p>Ноутбук в открытом виде, стоящий на столе рядом с большим монитором, создаёт перепад уровней глаз в 20 сантиметров. Шея вынуждена постоянно поворачиваться и опускаться. Подвесной наклонный кронштейн для ноутбука ставит оба экрана в одну линию.</p>
      `
    },
    {
      id: "5-desk-mistakes",
      title: "5 ошибок в организации рабочего стола, которые снижают продуктивность",
      readTime: "7–8 минут",
      image: "images/products/202404204-10.webp",
      preview: "Рассказываем о 5 самых распространенных эргономических ошибках на рабочих местах и простых способах их избежать раз и навсегда.",
      content: `
        <p class="article-lead">Большинство людей винят в усталости к концу дня нехватку сна или сложный проект. Но очень часто настоящая причина — скрытые микронагрузки, возникающие из-за неочевидных ошибок в расстановке техники на столе.</p>

        <h3>Ошибка 1. Монитор расположен ниже горизонтали взгляда</h3>
        <p>Человеческая голова весит около 5 кг при нейтральном вертикальном положении. Наклон головы вперед всего на 15 градусов увеличивает нагрузку на шейные позвонки до 12 кг, а наклон на 30 градусов — до невероятных 18 кг!</p>
        <p><strong>Решение:</strong> Верхняя треть экрана монитора должна находиться ровно на уровне глаз при прямой посадке. Подставка Focus Station поднимает экран на 9 см, возвращая шее естественный изгиб.</p>

        <h3>Ошибка 2. «Хаотичный склад» перед клавиатурой</h3>
        <p>Когда между клавиатурой и краем стола лежат телефон, ключи, флешки и чеки, запястья опираются на острый край стола. Это пережимает срединный нерв и приводит к развитию туннельного синдрома.</p>

        <h3>Ошибка 3. Свободно свисающие кабели питания</h3>
        <p>Каждый свисающий провод — это потенциальный риск зацепить его ногой и сбросить ноутбук. Спрячьте удлинитель в подвесной кронштейн Power Strip.</p>
      `
    }
  ],

  // --- 11. FAQ (Часто задаваемые вопросы) ---
  faq: [
    {
      q: "Выдержит ли полка тяжелый монитор или кронштейн на струбцине?",
      a: "Да, запас прочности огромный. Опоры выполнены из конструкционной стали толщиной 3 мм с лазерным раскроем, а сама полка имеет внутреннее усиление. Конструкция рассчитана на распределенную нагрузку до 45 кг (для версии 85–90 см) и до 60 кг (для версии 116–120 см). Вы можете смело ставить тяжелые 34–49\" ультраширокие мониторы или фиксировать мониторные кронштейны."
    },
    {
      q: "Не поцарапает ли подставка поверхность моего рабочего стола?",
      a: "Исключено. На подошвах всех стальных опор снизу установлены толстые демпферы из плотного прессованного шерстяного фетра и виброгасящего силикона. Подставка не только не оставляет микроцарапин даже на деликатных лакированных столешницах, но и намертво сцепляется со столом, не скользя при случайных толчках."
    },
    {
      q: "Подходят ли аксессуары T-Track к подставкам других производителей?",
      a: "Фирменный паз T-Track — это наша собственная инженерная разработка GeekNook. Геометрия профиля, ширина фаски и допуски фрезеровки рассчитаны так, чтобы наши модули (стойка для наушников, держатель ноутбука, полка для Mac) скользили плавно и фиксировались без малейшего люфта. Для гарантии идеальной посадки мы рекомендуем использовать аксессуары вместе с подставками серии Focus Station."
    },
    {
      q: "Подходит ли держатель Laptop Stand под ноутбуки на Windows?",
      a: "Да, абсолютно. Мы спроектировали кронштейны Laptop Stand Open и Closed универсальными: они подходят для любых ноутбуков с диагональю от 13 до 17 дюймов (MacBook, Lenovo ThinkPad, ASUS ROG/ZenBook, Dell XPS, HP и других) толщиной корпуса до 22 мм. Все контактные зоны оклеены мягким фетром, исключающим появление потертостей."
    },
    {
      q: "Как правильно ухаживать за натуральным деревом и шпоном?",
      a: "Все деревянные элементы покрыты немецким премиальным масло-воском Osmo. Оно оставляет поры дерева открытыми («дышащими»), подчеркивает глубокую текстуру и защищает поверхность от влаги, кофе и пыли. Для ухода достаточно протирать полку сухой или слегка влажной салфеткой из микрофибры. Не используйте агрессивные спиртовые или абразивные чистящие средства."
    },
    {
      q: "Как устроена доставка по России и проверка при получении?",
      a: "Мы надежно упаковываем каждый заказ в ударопрочные коробки с индивидуальными вспененными ложементами. Доставка в пункт выдачи СДЭК бесплатная. Отправляем готовый товар со склада не позднее 2 рабочих дней после подтверждения заказа. Вы можете открыть посылку и проверить целостность изделия в пункте выдачи перед оплатой."
    }
  ],
  // --- 12. ЮРИДИЧЕСКАЯ ИНФОРМАЦИЯ И СЕРВИС ---
  legal: {}, // Lazy-loaded on demand from js/data/legal-data.json (~148 KB saved on boot)

  // --- 13.
  // --- 13. ГОТОВЫЕ ИНЖЕНЕРНЫЕ КОМПЛЕКТЫ (BUNDLES) ---
  bundles: [
    {
      id: "bundle-developer-pro",
      title: "Developer Pro Setup",
      subtitle: "Флагманский комплект для инженеров, архитекторов кода и создателей IT-продуктов.",
      badge: "Выбор разработчиков • -25%",
      oldPrice: 16160,
      price: 12120,
      sku: "GN-BDL-001",
      part: "GN-BDL-001",
      savings: "Экономия 4 040 ₽",
      image: "images/products/202404206-09.webp",
      items: [
        "Focus Station 85 (Массив дуба, 85 × 9 × 23 см)",
        "Держатель ноутбука Laptop Stand Closed",
        "Кронштейн для наушников Headphone Stand",
        "Шерстяной коврик Desk Mat Dark (80×40 см)"
      ],
      productIds: ["focus-station-oak", "laptop-closed", "headphone-stand", "desk-mat-dark"]
    },
    {
      id: "bundle-creator-studio",
      title: "Creator Studio Suite",
      subtitle: "Увеличенное рабочее поле для 3D-моделирования, видеомонтажа и дизайна.",
      badge: "Для творчества • -25%",
      oldPrice: 20969,
      price: 15727,
      sku: "GN-BDL-002",
      part: "GN-BDL-002",
      savings: "Экономия 5 242 ₽",
      image: "images/products/202404217-09.webp",
      items: [
        "Focus Station 116 (Американский орех, 116 × 9 × 23 см)",
        "Держатель ноутбука Laptop Stand Open",
        "Подвесная полка Mac Studio / Mini Shelf",
        "Увеличенный коврик Desk Mat XL (120×60 см)"
      ],
      productIds: ["focus-station-walnut", "laptop-open", "mac-shelf", "desk-mat-xl"]
    },
    {
      id: "bundle-minimalist-focus",
      title: "Minimalist Focus",
      subtitle: "Чистая эстетика и тактильный комфорт для компактных рабочих мест.",
      badge: "Минимализм • -25%",
      oldPrice: 16060,
      price: 12045,
      sku: "GN-BDL-003",
      part: "GN-BDL-003",
      savings: "Экономия 4 015 ₽",
      image: "images/products/20240408-09.webp",
      items: [
        "Focus Station 85 (Светлый дуб, 85 × 9 × 23 см)",
        "Док-станция для телефона Phone Dock",
        "Скрытый органайзер проводов Cable Organizer",
        "Светлый коврик Desk Mat Light (80×40 см)"
      ],
      productIds: ["focus-station-oak", "phone-dock", "cable-organizer", "desk-mat-light"]
    }
  ]
};

// Catalogue reference verified against the user-supplied price list, 2026-10-15.
// Internal warehouse SKUs and barcodes are retained; article is a separate identifier.
const VERIFIED_CATALOGUE = {
  "focus-station-walnut": {
    "title": "Focus Station Walnut",
    "url": "https://geeknook.ru/tproduct/777379134633-focus-station-walnut",
    "variants": [
      {
        "article": "202404201",
        "option": "85 см",
        "rrp": 9990,
        "dimensions": [
          85.0,
          9.0,
          23.0
        ],
        "name": "Monitor Stand GEEK NOOK Focus Station 85x9x23 cm, Walnut"
      },
      {
        "article": "202404202",
        "option": "116 см",
        "rrp": 11990,
        "dimensions": [
          116.0,
          9.0,
          23.0
        ],
        "name": "Monitor Stand GEEK NOOK Focus Station 116x9x23 cm, Walnut"
      }
    ]
  },
  "focus-station-oak": {
    "title": "Focus Station Oak",
    "url": "https://geeknook.ru/tproduct/502058338873-focus-station-oak",
    "variants": [
      {
        "article": "2024042003",
        "option": "85 см",
        "rrp": 9990,
        "dimensions": [
          85.0,
          9.0,
          23.0
        ],
        "name": "Monitor stand GEEK NOOK Focus Station 85x9x23 cm, Oak"
      },
      {
        "article": "2024042004",
        "option": "116 см",
        "rrp": 11990,
        "dimensions": [
          116.0,
          9.0,
          23.0
        ],
        "name": "Monitor stand GEEK NOOK Focus Station 116x9x23 cm, Oak"
      }
    ]
  },
  "focus-station-black": {
    "title": "Focus Station Black",
    "url": "https://geeknook.ru/tproduct/251091866813-focus-station-black",
    "variants": [
      {
        "article": "202404205",
        "option": "85 см",
        "rrp": 9990,
        "dimensions": [
          85.0,
          9.0,
          23.0
        ],
        "name": "Monitor stand GEEK NOOK Focus Station 85x9x23 cm, Black"
      },
      {
        "article": "2024042006",
        "option": "116 см",
        "rrp": 11990,
        "dimensions": [
          116.0,
          9.0,
          23.0
        ],
        "name": "Monitor stand GEEK NOOK Focus Station 116x9x23 cm, Black"
      }
    ]
  },
  "laptop-closed": {
    "title": "Laptop Stand Closed",
    "url": "https://geeknook.ru/tproduct/586776083813-laptop-stand-closed",
    "variants": [
      {
        "article": "202404203",
        "option": null,
        "rrp": 2990,
        "dimensions": [
          18.8,
          8.4,
          13.9
        ],
        "name": "Laptop Closed GEEK NOOK Bracket 18.8x8.4x13.9 cm, Black"
      }
    ]
  },
  "laptop-open": {
    "title": "Laptop Stand Open",
    "url": "https://geeknook.ru/tproduct/195475220803-laptop-stand-open",
    "variants": [
      {
        "article": "202404204",
        "option": null,
        "rrp": 2590,
        "dimensions": [
          28.2,
          14.8,
          21.2
        ],
        "name": "Laptop Open GEEK NOOK Bracket 28.2 x 14.8 x 21.2 cm, Black"
      }
    ]
  },
  "cable-organizer": {
    "title": "Cable Organizer Power Strip",
    "url": "https://geeknook.ru/tproduct/878756064603-cable-organizer",
    "variants": [
      {
        "article": "202404206",
        "option": null,
        "rrp": 3390,
        "dimensions": [
          35.0,
          7.6,
          10.6
        ],
        "name": "Cable Manager Bracket GEEK NOOK Power Strip 35x7.6x10.6 cm, Black"
      }
    ]
  },
  "headphone-stand": {
    "title": "Headphone Stand",
    "url": "https://geeknook.ru/tproduct/803895958133-headphone-stand",
    "variants": [
      {
        "article": "202404207",
        "option": null,
        "rrp": 1990,
        "dimensions": [
          28.6,
          3.7,
          10.6
        ],
        "name": "Headphones Stand GEEK NOOK 28.6 x 3.7 x 10.6 cm, Black"
      }
    ]
  },
  "phone-dock": {
    "title": "Phone Dock",
    "url": "https://geeknook.ru/tproduct/317276387523-phone-dock",
    "variants": [
      {
        "article": "202404208",
        "option": "Чёрный (сталь)",
        "rrp": 1490,
        "dimensions": [
          14.6,
          4.0,
          6.1
        ],
        "name": "Phone Stand GEEK NOOK 14.6x4x6.1 cm, Black"
      },
      {
        "article": "202404220",
        "option": "Орех (Walnut)",
        "rrp": 3390,
        "dimensions": [
          11.0,
          10.3,
          11.0
        ],
        "name": "Bracket stand for IPhone, GEEK NOOK 11x10.3x11 cm, Walnut"
      }
    ]
  },
  "gamepad-stand": {
    "title": "Gamepad Stand",
    "url": "https://geeknook.ru/tproduct/695845925373-gamepad-stand",
    "variants": [
      {
        "article": "202404210",
        "option": "Xbox / PS5",
        "rrp": 1990,
        "dimensions": [
          19.1,
          6.0,
          8.0
        ],
        "name": "Gamepad Stand GEEK NOOK XBOX 19.1x6x8 cm, Black"
      },
      {
        "article": "202404209",
        "option": "Nintendo Switch",
        "rrp": 1990,
        "dimensions": [
          19.1,
          5.6,
          11.6
        ],
        "name": "Gamepad Stand GEEK NOOK Nintendo Switch 19.1x5.6x11.6 cm, Black"
      }
    ]
  },
  "cable-organizer-mini": {
    "title": "Cable Manager Mini",
    "url": null,
    "variants": [
      {
        "article": "202404213",
        "option": null,
        "rrp": 990,
        "dimensions": [
          4.0,
          2.7,
          5.0
        ],
        "name": "Cable Manager GEEK NOOK Mini 4x2.7x5 cm, Black"
      }
    ]
  },
  "shelf-45": {
    "title": "Bracket Shelf 45",
    "url": null,
    "variants": [
      {
        "article": "202404214",
        "option": null,
        "rrp": 5990,
        "dimensions": [
          45.0,
          3.7,
          23.6
        ],
        "name": "Bracket Shelf GEEK NOOK  45x3.7x23.6 cm, Black"
      }
    ]
  },
  "mac-shelf": {
    "title": "Mac Studio / Mini Shelf",
    "url": "https://geeknook.ru/tproduct/955199156513-mac-studio-mini-shelf",
    "variants": [
      {
        "article": "202404217",
        "option": null,
        "rrp": 3390,
        "dimensions": [
          20.0,
          6.7,
          20.0
        ],
        "name": "Bracket shelf GEEK NOOK for MAC MINI 20x6.7x20 cm, Black"
      }
    ]
  },
  "u-shelf": {
    "title": "U-Shelf",
    "url": "https://geeknook.ru/tproduct/207545635063-u-shelf",
    "variants": [
      {
        "article": "202404219",
        "option": null,
        "rrp": 3290,
        "dimensions": [
          20.0,
          4.7,
          20.0
        ],
        "name": "Bracket shelf universal GEEK NOOK U-Shelf 20x4.7x20 cm, Black"
      }
    ]
  },
  "switch-stand": {
    "title": "Switch Console Stand",
    "url": null,
    "variants": [
      {
        "article": "202404218",
        "option": null,
        "rrp": 1990,
        "dimensions": [
          20.0,
          7.6,
          17.4
        ],
        "name": "Stand Bracket GEEK NOOK for Nintendo Switch Console 20x7.6x17.4 cm, Black"
      }
    ]
  },
  "desk-mat-xl": {
    "title": "Desk Mat XL",
    "url": "https://geeknook.ru/tproduct/323112815413-desk-mat-xl",
    "variants": [
      {
        "article": "20240400",
        "option": "80 × 40 см",
        "rrp": 1190,
        "dimensions": [
          80.0,
          40.0
        ],
        "name": "Mouse pad GEEK NOOK 80*40CM Black Felt"
      },
      {
        "article": "20240402",
        "option": "100 × 50 см",
        "rrp": 1490,
        "dimensions": [
          100.0,
          50.0
        ],
        "name": "Mouse pad GEEK NOOK 100*50CM Black Felt"
      },
      {
        "article": "20240403",
        "option": "120 × 60 см",
        "rrp": 2999,
        "dimensions": [
          120.0,
          60.0
        ],
        "name": "Mouse pad GEEK NOOK 120*60CM Black Felt"
      }
    ]
  },
  "desk-mat-dark": {
    "title": "Desk Mat Dark",
    "url": "https://geeknook.ru/tproduct/155502869193-desk-mat-dark",
    "variants": [
      {
        "article": "20240404",
        "option": "80 × 40 см",
        "rrp": 1190,
        "dimensions": [
          80.0,
          40.0
        ],
        "name": "Mouse pad GEEK NOOK 80*40CM Dark Gray Felt"
      },
      {
        "article": "20240406",
        "option": "100 × 50 см",
        "rrp": 1490,
        "dimensions": [
          100.0,
          50.0
        ],
        "name": "Mouse pad GEEK NOOK 100*50CM Dark Gray Felt"
      },
      {
        "article": "20240407",
        "option": "120 × 60 см",
        "rrp": 1690,
        "dimensions": [
          120.0,
          60.0
        ],
        "name": "Mouse pad GEEK NOOK 120*60CM Dark Gray Felt"
      }
    ]
  },
  "desk-mat-light": {
    "title": "Desk Mat Light",
    "url": "https://geeknook.ru/tproduct/335154421423-desk-mat-light",
    "variants": [
      {
        "article": "20240408",
        "option": "80 × 40 см",
        "rrp": 1190,
        "dimensions": [
          80.0,
          40.0
        ],
        "name": "Mouse pad GEEK NOOK 80*40CM Light Gray Felt"
      },
      {
        "article": "20240410",
        "option": "100 × 50 см",
        "rrp": 1490,
        "dimensions": [
          100.0,
          50.0
        ],
        "name": "Mouse pad GEEK NOOK 100*50CM Light Gray Felt"
      },
      {
        "article": "20240411",
        "option": "120 × 60 см",
        "rrp": 1690,
        "dimensions": [
          120.0,
          60.0
        ],
        "name": "Mouse pad GEEK NOOK 120*60CM Light Gray Felt"
      }
    ]
  }
};
for (const p of [...GEEKNOOK_DATA.boards, ...GEEKNOOK_DATA.accessories, ...GEEKNOOK_DATA.mats]) {
  const reference = VERIFIED_CATALOGUE[p.id];
  if (!reference) continue;
  p.catalogUrl = reference.url;
  p.catalogVariants = reference.variants;
  for (const variant of reference.variants) {
    const dimensions = variant.dimensions.map(n => String(n).replace('.', ',')).join(' × ') + ' см';
    if (variant.option && p.skus && p.skus[variant.option]) {
      const sku = p.skus[variant.option];
      sku.part = variant.article;
      sku.price = variant.rrp;
      sku.dimensions = dimensions;
      if (p.optionPrices) p.optionPrices[variant.option] = variant.rrp;
    } else if (!variant.option) {
      p.part = variant.article;
      p.price = variant.rrp;
      p.specs['Габариты'] = dimensions;
    }
  }
}
// The black felt range is identified by articles, not by its model label XL.
GEEKNOOK_DATA.mats.find(p => p.id === 'desk-mat-xl').specs['Цвет'] = 'Чёрный';

// Flatten all products for fast ID lookup across cart, quick view, etc.
// Include legacy aliases (focus-station-900, focus-board-600, focus-station-1200) for seamless backwards compatibility
const legacyAliases = [
  { ...GEEKNOOK_DATA.boards[0], id: "focus-station-1200" },
  { ...GEEKNOOK_DATA.boards[1], id: "focus-board-600" },
  { ...GEEKNOOK_DATA.boards[2], id: "focus-station-900" },
  {
    id: "cable-mini",
    title: "Cable Manager Mini",
    subtitle: "Компактный держатель кабелей",
    category: "accessories",
    price: 990,
    oldPrice: 1999,
    sku: "GN-ACC-011",
    part: "202404213",
    barcode: "460042888822",
    images: ["images/products/202404213-01.webp", "images/products/202404213-02.webp", "images/products/202404213-03.webp", "images/products/202404213-04.webp"],
    specs: {
      "Артикул": "202404213 (SKU GN-ACC-011)",
      "Штрихкод (EAN13)": "460042888822",
      "Габариты": "4 × 2,7 × 5 см"
    }
  },
  {
    id: "magnetic-catch",
    title: "T-Track Magnetic Catch (4 шт.)",
    subtitle: "Комплект неодимовых магнитных фиксаторов N52",
    category: "accessories",
    price: 1500,
    oldPrice: 2999,
    sku: "GN-MAG-4",
    part: "GN-MAG-4",
    barcode: "460042888890",
    images: ["images/products/202404213-02.webp"],
    specs: {
      "Артикул": "GN-MAG-4",
      "Штрихкод (EAN13)": "460042888890",
      "Комплектность": "4 магнитных фиксатора N52"
    }
  },
  {
    id: "stealth-kit",
    title: "All-in-One Stealth Cable Kit",
    subtitle: "Полный комплект скрытого кабель-менеджмента",
    category: "accessories",
    price: 3990,
    oldPrice: 5490,
    sku: "GN-STEALTH-KIT",
    part: "GN-STEALTH-KIT",
    barcode: "460042888891",
    images: ["images/products/202404206-01.webp", "images/products/202404213-01.webp"],
    specs: {
      "Артикул": "GN-STEALTH-KIT",
      "Штрихкод (EAN13)": "460042888891",
      "Состав комплекта": "Подвесной лоток Power Strip + 4 магнитных держателя N52 + клипсы"
    }
  }
];

GEEKNOOK_DATA.allProducts = [
  ...GEEKNOOK_DATA.boards,
  ...legacyAliases,
  ...GEEKNOOK_DATA.accessories,
  ...GEEKNOOK_DATA.mats
];

// BEGIN STOCK IMPORT
const stockSnapshot = {
  "202404201": [
    9990,
    6,
    0
  ],
  "202404202": [
    11990,
    6,
    0
  ],
  "2024042003": [
    9990,
    6,
    0
  ],
  "2024042004": [
    11990,
    6,
    0
  ],
  "202404205": [
    9990,
    6,
    0
  ],
  "2024042006": [
    11990,
    6,
    0
  ],
  "202404203": [
    2990,
    6,
    0
  ],
  "202404204": [
    2590,
    6,
    0
  ],
  "202404206": [
    3390,
    6,
    0
  ],
  "202404207": [
    1990,
    6,
    0
  ],
  "202404208": [
    1490,
    6,
    0
  ],
  "202404209": [
    1990,
    6,
    0
  ],
  "202404210": [
    1990,
    6,
    0
  ],
  "202404213": [
    990,
    6,
    0
  ],
  "202404214": [
    5990,
    6,
    0
  ],
  "202404217": [
    3390,
    6,
    0
  ],
  "202404219": [
    3290,
    6,
    0
  ],
  "202404218": [
    1990,
    6,
    0
  ],
  "202404220": [
    3390,
    6,
    0
  ],
  "20240400": [
    1190,
    6,
    0
  ],
  "20240402": [
    1490,
    6,
    0
  ],
  "20240403": [
    2999,
    6,
    0
  ],
  "20240404": [
    1190,
    6,
    0
  ],
  "20240406": [
    1490,
    6,
    0
  ],
  "20240407": [
    1690,
    6,
    0
  ],
  "20240408": [
    1190,
    1,
    0
  ],
  "20240410": [
    1490,
    6,
    0
  ],
  "20240411": [
    1690,
    6,
    0
  ]
};
const stockCatalogTable = {
  "202404201": {
    "name": "Подставка под монитор / G4N-202404201 / Monitor Stand GEEK NOOK Focus Station 85x9x23 cm, Walnut",
    "category": "Подставки",
    "price": 9990,
    "stock": 6,
    "capped": true
  },
  "202404202": {
    "name": "Подставка под монитор / G4N-202404202 / Monitor Stand GEEK NOOK Focus Station 116x9x23 cm, Walnut",
    "category": "Подставки",
    "price": 11990,
    "stock": 6,
    "capped": true
  },
  "2024042003": {
    "name": "Подставка под монитор / G4N-2024042003 / Monitor stand GEEK NOOK Focus Station 85x9x23 cm, Oak",
    "category": "Подставки",
    "price": 9990,
    "stock": 6,
    "capped": true
  },
  "2024042004": {
    "name": "Подставка под монитор / G4N-2024042004 / Monitor stand GEEK NOOK Focus Station 116x9x23 cm, Oak",
    "category": "Подставки",
    "price": 11990,
    "stock": 6,
    "capped": true
  },
  "202404205": {
    "name": "Подставка под монитор / G4N-202404205 / Monitor stand GEEK NOOK Focus Station 85x9x23 cm, Black",
    "category": "Подставки",
    "price": 9990,
    "stock": 6,
    "capped": true
  },
  "2024042006": {
    "name": "Подставка под монитор / G4N-2024042006 / Monitor stand GEEK NOOK Focus Station 116x9x23 cm, Black",
    "category": "Подставки",
    "price": 11990,
    "stock": 6,
    "capped": true
  },
  "202404203": {
    "name": "Кронштейн / G4N-202404203 / Laptop Closed GEEK NOOK Bracket 18.8x8.4x13.9 cm, Black",
    "category": "Кронштейны и модули",
    "price": 2990,
    "stock": 6,
    "capped": true
  },
  "202404204": {
    "name": "Кронштейн / G4N-202404204 / Laptop Open GEEK NOOK Bracket 28.2 x 14.8 x 21.2 cm, Black",
    "category": "Кронштейны и модули",
    "price": 2590,
    "stock": 6,
    "capped": true
  },
  "202404206": {
    "name": "Кронштейн / G4N-202404206 / Cable Manager Bracket GEEK NOOK Power Strip 35x7.6x10.6 cm, Black",
    "category": "Кронштейны и модули",
    "price": 3390,
    "stock": 6,
    "capped": true
  },
  "202404207": {
    "name": "Кронштейн / G4N-202404207 / Headphones Stand GEEK NOOK 28.6 x 3.7 x 10.6 cm, Black",
    "category": "Кронштейны и модули",
    "price": 1990,
    "stock": 6,
    "capped": true
  },
  "202404208": {
    "name": "Кронштейн / G4N-202404208 / Phone Stand GEEK NOOK  14.6x4x6.1 cm, Black",
    "category": "Кронштейны и модули",
    "price": 1490,
    "stock": 6,
    "capped": true
  },
  "202404209": {
    "name": "Кронштейн / G4N-202404209 / Gamepad Stand GEEK NOOK Nintendo Switch 19.1x5.6x11.6 cm, Black",
    "category": "Кронштейны и модули",
    "price": 1990,
    "stock": 6,
    "capped": true
  },
  "202404210": {
    "name": "Кронштейн / G4N-202404210 / Gamepad Stand GEEK NOOK XBOX 19.1x6x8 cm, Black",
    "category": "Кронштейны и модули",
    "price": 1990,
    "stock": 6,
    "capped": true
  },
  "202404213": {
    "name": "Кронштейн / G4N-202404213 / Cable Manager GEEK NOOK Mini 4x2.7x5 cm, Black",
    "category": "Кронштейны и модули",
    "price": 990,
    "stock": 6,
    "capped": true
  },
  "202404214": {
    "name": "Кронштейн / G4N-202404214 / Bracket Shelf GEEK NOOK  45x3.7x23.6 cm, Black",
    "category": "Кронштейны и модули",
    "price": 5990,
    "stock": 6,
    "capped": true
  },
  "202404217": {
    "name": "Кронштейн / G4N-202404217 / Bracket shelf GEEK NOOK for MAC MINI 20x6.7x20 cm, Black",
    "category": "Кронштейны и модули",
    "price": 3390,
    "stock": 6,
    "capped": true
  },
  "202404219": {
    "name": "Кронштейн / G4N-202404219 / Bracket shelf universal GEEK NOOK U-Shelf 20x4.7x20 cm, Black",
    "category": "Кронштейны и модули",
    "price": 3290,
    "stock": 6,
    "capped": true
  },
  "202404218": {
    "name": "Кронштейн / G4N-202404218 / Stand Bracket GEEK NOOK for Nintendo Switch Console 20x7.6x17.4 cm, Black",
    "category": "Кронштейны и модули",
    "price": 1990,
    "stock": 6,
    "capped": true
  },
  "202404220": {
    "name": "Кронштейн / G4N-202404220 / Bracket stand for IPhone, GEEK NOOK 11x10.3x11 cm, Walnut",
    "category": "Кронштейны и модули",
    "price": 3390,
    "stock": 6,
    "capped": true
  },
  "20240400": {
    "name": "Коврик для мыши / G4N-20240400 / Mouse pad GEEK NOOK 80*40CM Black Felt",
    "category": "Коврики",
    "price": 1190,
    "stock": 6,
    "capped": true
  },
  "20240402": {
    "name": "Коврик для мыши / G4N-20240402 / Mouse pad GEEK NOOK 100*50CM Black Felt",
    "category": "Коврики",
    "price": 1490,
    "stock": 6,
    "capped": true
  },
  "20240403": {
    "name": "Коврик для мыши / G4N-20240403 / Mouse pad GEEK NOOK 120*60CM Black Felt",
    "category": "Коврики",
    "price": 2999,
    "stock": 6,
    "capped": true
  },
  "20240404": {
    "name": "Коврик для мыши / G4N-20240404 / Mouse pad GEEK NOOK 80*40CM Dark Gray Felt",
    "category": "Коврики",
    "price": 1190,
    "stock": 6,
    "capped": true
  },
  "20240406": {
    "name": "Коврик для мыши / G4N-20240406 / Mouse pad GEEK NOOK 100*50CM Dark Gray Felt",
    "category": "Коврики",
    "price": 1490,
    "stock": 6,
    "capped": true
  },
  "20240407": {
    "name": "Коврик для мыши / G4N-20240407 / Mouse pad GEEK NOOK 120*60CM Dark Gray Felt",
    "category": "Коврики",
    "price": 1690,
    "stock": 6,
    "capped": true
  },
  "20240408": {
    "name": "Коврик для мыши / G4N-20240408 / Mouse pad GEEK NOOK 80*40CM Light Gray Felt",
    "category": "Коврики",
    "price": 1190,
    "stock": 1,
    "capped": false
  },
  "20240410": {
    "name": "Коврик для мыши / G4N-20240410 / Mouse pad GEEK NOOK 100*50CM Light Gray Felt",
    "category": "Коврики",
    "price": 1490,
    "stock": 6,
    "capped": true
  },
  "20240411": {
    "name": "Коврик для мыши / G4N-20240411 / Mouse pad GEEK NOOK 120*60CM Light Gray Felt",
    "category": "Коврики",
    "price": 1690,
    "stock": 6,
    "capped": true
  }
};
GEEKNOOK_DATA.stockDate = "2026-12-10";
GEEKNOOK_DATA.stockSnapshotHash = "70393d1f9c89dacb";
// END STOCK IMPORT

const inventoryAliases = {
  'addon-laptop': 'laptop-open',
  'addon-headphones': 'headphone-stand',
  'addon-gamepad': 'gamepad-stand',
  'addon-phone': 'phone-dock',
  'addon-mac': 'mac-shelf',
  'addon-cable': 'cable-organizer',
  'addon-mat': 'desk-mat-xl'
};

GEEKNOOK_DATA.getProduct = id => GEEKNOOK_DATA.allProducts.find(product => product.id === (inventoryAliases[id] || id));
GEEKNOOK_DATA.getDefaultOption = (product) => {
  if (!product) return 'Стандарт';
  return (product.options?.lengths || product.options?.sizes || product.options?.variants || [])[0] || 'Стандарт';
};
GEEKNOOK_DATA.getFirstAvailableOption = (product) => {
  if (!product) return 'Стандарт';
  const options = product.options?.lengths || product.options?.sizes || product.options?.variants || [];
  if (!options.length) return 'Стандарт';
  const inStockOpt = options.find(opt => {
    const v = product.skus?.[opt];
    return v && (v.stock ?? 0) > 0;
  });
  return inStockOpt || options[0];
};
GEEKNOOK_DATA.getVariant = (id, option = '') => {
  const product = GEEKNOOK_DATA.getProduct(id);
  if (!product) return null;
  const options = Object.keys(product.skus || {});
  const selected = options.find(label => option === label || option.startsWith(label + ' (') || option.includes('(' + label + ')'))
    || options[0];
  return product.skus?.[selected] || product;
};

const syncBaselineCatalogStock = () => {
  for (const product of GEEKNOOK_DATA.allProducts) {
    if (product.skus) {
      for (const [option, variant] of Object.entries(product.skus)) {
        const entry = stockSnapshot[variant.part];
        if (entry) {
          [variant.price, variant.stock, variant.initialSpent = 0] = entry;
          variant.initialStock = variant.stock + (variant.initialSpent || 0);
          (product.optionPrices ||= {})[option] = variant.price;
        } else {
          // Anything absent from active stock table is strictly unavailable (0 left)
          variant.stock = 0;
          variant.initialStock = 0;
          variant.initialSpent = 0;
        }
      }
      const defVariant = GEEKNOOK_DATA.getVariant(product.id);
      if (defVariant && defVariant !== product) {
        product.price = defVariant.price || product.price;
      }
    } else {
      const entry = stockSnapshot[product.part];
      if (entry) {
        [product.price, product.stock, product.initialSpent = 0] = entry;
        product.initialStock = product.stock + (product.initialSpent || 0);
      } else {
        product.stock = 0;
        product.initialStock = 0;
        product.initialSpent = 0;
      }
    }
  }
};
syncBaselineCatalogStock();

const bundleOptions = {
  'bundle-developer-pro': ['85 см', '', '', '80 × 40 см'],
  'bundle-creator-studio': ['116 см', '', '', '120 × 60 см'],
  'bundle-minimalist-focus': ['85 см', '', '', '80 × 40 см']
};
for (const bundle of GEEKNOOK_DATA.bundles) {
  bundle.components = bundle.productIds.map((id, index) => ({ id, option: bundleOptions[bundle.id][index] }));
}

for (const addon of GEEKNOOK_DATA.configurator.addons) {
  const product = GEEKNOOK_DATA.getProduct(addon.id);
  if (product) addon.price = product.price;
}

// --- LIVE REACTIVE STOCK LEDGER ENGINE ---
(function initGeekNookStockEngine() {
  const STORAGE_KEY = 'geeknook_stock_ledger';
  const CHANNEL_NAME = 'geeknook_stock_sync';
  const listeners = new Set();
  const baseTable = {};

  const MAX_PUBLIC_QTY = 20;
  const DEFAULT_STOCK_WORKER_URL = 'https://geeknook-stock.sergeykozlov2006.workers.dev';

  for (const [code, entry] of Object.entries(stockSnapshot)) {
    const meta = stockCatalogTable[code] || {};
    const freeStock = Number(entry[1]) || 0;
    const initialSpent = Number(entry[2] ?? meta.initialSpent ?? 0) || 0;
    baseTable[code] = {
      code,
      name: meta.name || `Товар ${code}`,
      category: meta.category || 'Каталог',
      price: Number(entry[0] ?? meta.price ?? 0) || 0,
      initialStock: meta.initialStock ?? (freeStock + initialSpent),
      initialSpent,
      baseFreeStock: freeStock,
      capped: meta.capped ?? (freeStock >= 6)
    };
  }

  let serverItems = null;
  let serverMovements = null;
  let serverConnected = false;

  const emptyLedger = () => ({
    snapshotHash: GEEKNOOK_DATA.stockSnapshotHash || '',
    stockDate: GEEKNOOK_DATA.stockDate || '',
    deductions: {},
    committedOrders: [],
    movements: [],
    customOverride: null,
    updatedAt: null
  });

  const STALE_SERVER_SNAPSHOT_HASH = '70393d1f9c89dacb';

  const assignServerItems = (json) => {
    const items = json?.items;
    if (!items) return;
    if (json.snapshotHash === STALE_SERVER_SNAPSHOT_HASH) {
      serverItems = Object.fromEntries(Object.entries(items).map(([code, row]) => {
        const base = baseTable[code];
        return [code, base && row && typeof row === 'object' ? { ...row, price: base.price } : row];
      }));
    } else {
      serverItems = items;
    }
  };

  const getStorage = () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    } catch (_) {}
    return null;
  };

  const readLedger = () => {
    const store = getStorage();
    if (!store) return emptyLedger();
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) return emptyLedger();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return emptyLedger();
      const curHash = GEEKNOOK_DATA.stockSnapshotHash || '';
      // If a newer stock table was deployed in repo, discard obsolete deltas from old tables
      if (curHash && parsed.snapshotHash && parsed.snapshotHash !== curHash) {
        const fresh = emptyLedger();
        try { store.setItem(STORAGE_KEY, JSON.stringify(fresh)); } catch (_) {}
        return fresh;
      }
      return {
        ...emptyLedger(),
        ...parsed,
        deductions: (parsed.deductions && typeof parsed.deductions === 'object') ? parsed.deductions : {},
        committedOrders: Array.isArray(parsed.committedOrders) ? parsed.committedOrders : [],
        movements: Array.isArray(parsed.movements) ? parsed.movements : []
      };
    } catch (_) {
      return emptyLedger();
    }
  };

  const writeLedger = (ledger) => {
    const store = getStorage();
    if (!store) return;
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(ledger));
    } catch (_) {}
  };

  const emitUpdate = (detail = {}) => {
    listeners.forEach(fn => {
      try { fn(detail); } catch (_) {}
    });
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('geeknook:stock-updated', { detail }));
      } catch (_) {}
    }
  };

  let bc = null;
  if (typeof window !== 'undefined' && typeof window.BroadcastChannel !== 'undefined') {
    try {
      bc = new window.BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (event) => {
        if (event?.data?.type === 'STOCK_SYNC') {
          applyAllToCatalog();
          emitUpdate({ source: 'broadcast' });
        }
      };
    } catch (_) {}
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY || e.key === 'geeknook_cart') {
        applyAllToCatalog();
        emitUpdate({ source: 'storage' });
      }
    });
  }

  const getComputedTable = () => {
    const ledger = readLedger();
    const sourceTable = (ledger.customOverride && typeof ledger.customOverride === 'object')
      ? ledger.customOverride
      : baseTable;
    const result = {};
    for (const [code, row] of Object.entries(sourceTable)) {
      const serverRow = serverItems?.[code];
      const baseFree = serverRow ? Number(serverRow.stock) : Number(row.baseFreeStock ?? row.stock ?? 0);
      const localDelta = serverRow ? 0 : (Number(ledger.deductions[code]) || 0);
      const initialStock = serverRow
        ? Number(serverRow.initialStock ?? serverRow.stock ?? 0)
        : Number(row.initialStock ?? (baseFree + (Number(row.initialSpent) || 0)));
      const initialSpent = serverRow ? Number(serverRow.initialSpent || 0) : (Number(row.initialSpent) || 0);
      const orderSpent = serverRow ? Number(serverRow.orderSpent || 0) : Math.max(0, localDelta);
      const stock = Math.max(0, baseFree - localDelta);
      const capped = serverRow ? Boolean(serverRow.capped) : (Boolean(row.capped) && stock >= 6);
      const totalSpent = serverRow ? Number(serverRow.totalSpent ?? (initialSpent + orderSpent)) : (initialSpent + orderSpent);
      result[code] = {
        code,
        name: serverRow?.name || row.name || `Товар ${code}`,
        category: serverRow?.category || row.category || 'Каталог',
        price: Number(serverRow?.price ?? row.price ?? 0) || 0,
        initialStock,
        initialSpent,
        orderSpent,
        totalSpent,
        stock,
        capped
      };
    }
    return result;
  };

  const applyAllToCatalog = () => {
    const computed = getComputedTable();
    for (const product of GEEKNOOK_DATA.allProducts) {
      if (product.skus) {
        for (const variant of Object.values(product.skus)) {
          const entry = computed[variant.part];
          if (entry) {
            variant.stock = entry.stock;
            variant.stockCapped = Boolean(entry.capped);
            variant.initialStock = entry.initialStock;
            variant.totalSpent = entry.totalSpent;
            if (entry.price > 0) variant.price = entry.price;
          } else {
            variant.stock = 0;
            variant.stockCapped = false;
            variant.initialStock = 0;
            variant.totalSpent = 0;
          }
        }
        const firstVar = GEEKNOOK_DATA.getVariant(product.id);
        if (firstVar && firstVar !== product && firstVar.price) {
          product.price = firstVar.price;
        }
      } else {
        const entry = computed[product.part];
        if (entry) {
          product.stock = entry.stock;
          product.stockCapped = Boolean(entry.capped);
          product.initialStock = entry.initialStock;
          product.totalSpent = entry.totalSpent;
          if (entry.price > 0) product.price = entry.price;
        } else {
          product.stock = 0;
          product.stockCapped = false;
          product.initialStock = 0;
          product.totalSpent = 0;
        }
      }
    }
    return computed;
  };

  applyAllToCatalog();

  const expandItems = (items = []) => {
    const counts = new Map();
    const metaByCode = new Map();
    for (const rawItem of items) {
      if (!rawItem || !rawItem.id) continue;
      const itemQty = Math.max(1, parseInt(rawItem.quantity, 10) || 1);
      const bundle = GEEKNOOK_DATA.bundles?.find(b => b.id === rawItem.id);
      const components = bundle ? bundle.components : [{ id: rawItem.id, option: rawItem.option || '' }];
      for (const comp of components) {
        const product = GEEKNOOK_DATA.getProduct(comp.id);
        const opt = (comp.option && comp.option !== 'Стандарт') ? comp.option : (product ? GEEKNOOK_DATA.getDefaultOption(product) : '');
        const variant = GEEKNOOK_DATA.getVariant(comp.id, opt);
        const code = variant?.part || product?.part || comp.id;
        const available = Number.isInteger(variant?.stock) ? variant.stock : 0;
        counts.set(code, (counts.get(code) || 0) + itemQty);
        if (!metaByCode.has(code)) {
          metaByCode.set(code, {
            code,
            title: product?.title || rawItem.title || code,
            option: opt && opt !== 'Стандарт' ? opt : '',
            available
          });
        }
      }
    }
    return { counts, metaByCode };
  };

  const getProductTotalStock = (product) => {
    if (!product) return 0;
    const bundle = GEEKNOOK_DATA.bundles?.find(b => b.id === product.id);
    if (bundle) {
      const stocks = (bundle.components || []).map(comp => {
        const v = GEEKNOOK_DATA.getVariant(comp.id, comp.option || '');
        return Number.isInteger(v?.stock) ? v.stock : 0;
      });
      return stocks.length ? Math.min(...stocks) : 0;
    }
    const variants = product.skus ? Object.values(product.skus) : [product];
    return variants.reduce((sum, v) => sum + (Number.isInteger(v?.stock) ? Math.max(0, v.stock) : 0), 0);
  };

  const getVariantStock = (id, option = '') => {
    const bundle = GEEKNOOK_DATA.bundles?.find(b => b.id === id);
    if (bundle) {
      const stocks = (bundle.components || []).map(comp => {
        const v = GEEKNOOK_DATA.getVariant(comp.id, comp.option || '');
        return Number.isInteger(v?.stock) ? v.stock : 0;
      });
      return stocks.length ? Math.min(...stocks) : 0;
    }
    const v = GEEKNOOK_DATA.getVariant(id, option);
    return Number.isInteger(v?.stock) ? Math.max(0, v.stock) : 0;
  };

  const getApiEndpoint = () => {
    if (typeof window === 'undefined') return '';
    const explicit = window.GEEKNOOK_STOCK_API_URL || window.GEEKNOOK_WORKER_URL || DEFAULT_STOCK_WORKER_URL || '';
    if (explicit) return String(explicit).replace(/\/+$/, '');
    const apiBase = (window.GEEKNOOK_API_BASE_URL || '').replace(/\/$/, '');
    if (apiBase) return `${apiBase}/api/stock.php`;
    if (window.GEEKNOOK_ENABLE_STOCK_API === true) return '/api/stock.php';
    return '';
  };

  const fetchWithTimeout = async (url, options = {}, timeoutMs = 8000) => {
    if (typeof AbortController !== 'function') {
      return fetch(url, options);
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  const syncWithServer = async () => {
    const endpoint = getApiEndpoint();
    if (!endpoint || typeof fetch !== 'function') return null;
    try {
      const res = await fetchWithTimeout(endpoint, { method: 'GET', cache: 'no-store' }, 6000);
      const ctype = res.headers?.get?.('content-type') || '';
      if (!res.ok || !ctype.includes('application/json')) return null;
      const json = await res.json();
      if (json && json.success && json.items && Object.keys(json.items).length > 0) {
        assignServerItems(json);
        serverMovements = Array.isArray(json.recentMovements) ? json.recentMovements : [];
        serverConnected = true;
        applyAllToCatalog();
        emitUpdate({ source: 'server' });
        return json;
      }
    } catch (_) {}
    return null;
  };

  const checkAvailability = async (additions = [], existingCart = [], includeExisting = true) => {
    const combined = [...(includeExisting ? existingCart : []), ...additions];
    const { counts, metaByCode } = expandItems(combined);
    const shortages = [];
    for (const [code, reqQty] of counts.entries()) {
      const info = metaByCode.get(code) || { code, available: 0, title: code };
      const vEntry = getComputedTable()[code];
      const maxClient = vEntry?.capped ? MAX_PUBLIC_QTY : info.available;
      if (reqQty > maxClient) {
        shortages.push({ ...info, available: maxClient, requested: reqQty });
      }
    }
    if (shortages.length > 0) {
      return { ok: false, shortages, counts };
    }
    const endpoint = getApiEndpoint();
    if (endpoint && typeof fetch === 'function') {
      try {
        const itemsPayload = Array.from(counts.entries()).map(([code, quantity]) => ({ code, quantity }));
        const res = await fetchWithTimeout(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'check', items: itemsPayload })
        }, 7000);
        const ctype = res.headers?.get?.('content-type') || '';
        if (ctype.includes('application/json')) {
          const json = await res.json();
          if (json && json.items) {
            assignServerItems(json);
            serverConnected = true;
            applyAllToCatalog();
            emitUpdate({ source: 'server' });
          }
          if (res.status === 409 || json?.ok === false || json?.outOfStock) {
            return {
              ok: false,
              shortages: json.shortages || shortages,
              error: json.error || 'Недостаточно товара на складе'
            };
          }
        }
      } catch (_) {}
    }
    return { ok: true, shortages: [], counts };
  };

  // Receipt-only lookup. Without any item lines a legacy backend cannot deduct stock.
  const hasOrderReceipt = async (orderNumber) => {
    const endpoint = getApiEndpoint();
    if (!endpoint) return false;
    try {
      const response = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'commit', orderNumber })
      }, 5000);
      if (!response.ok) return false;
      const result = await response.json();
      return result.ok === true && result.alreadyCommitted === true;
    } catch (_) {
      return false;
    }
  };

  const commitOrder = async (orderNumber, items = [], orderType = 'cart') => {
    const safeOrderNo = String(orderNumber || `GN-${Date.now()}`).trim();
    const { counts } = expandItems(items);
    if (!counts.size) return { ok: true, deducted: {} };

    const ledger = readLedger();
    if (ledger.committedOrders.includes(safeOrderNo)) {
      return { ok: true, alreadyCommitted: true, deducted: {} };
    }

    const movementItems = Array.from(counts.entries()).map(([code, qty]) => ({ code, qty }));
    const endpoint = getApiEndpoint();
    let serverAcknowledged = false;
    if (endpoint && typeof fetch === 'function') {
      try {
        const options = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'commit',
            orderNumber: safeOrderNo,
            order_number: safeOrderNo,
            orderType,
            type: orderType,
            items: movementItems.map(m => ({ code: m.code, quantity: m.qty }))
          })
        };
        const deadline = Date.now() + 8000;
        for (let attempt = 0; attempt < 4 && Date.now() < deadline; attempt++) {
          const res = await fetchWithTimeout(endpoint, options, Math.max(1, deadline - Date.now()));
          if (!res.headers?.get?.('content-type')?.includes('application/json')) break;
          const json = await res.json();
          if (res.status === 409 && json?.pending === true) {
            if (attempt < 3 && Date.now() + 750 < deadline) {
              await new Promise(resolve => setTimeout(resolve, 750));
              continue;
            }
            break;
          }
          serverAcknowledged = res.ok && json?.ok === true && Boolean(json.committed || json.alreadyCommitted || (json.success === true && json.items));
          if (json && json.items) {
            assignServerItems(json);
            serverMovements = Array.isArray(json.recentMovements) ? json.recentMovements : serverMovements;
            serverConnected = true;
          }
          if (res.status === 409 || json?.outOfStock || json?.ok === false) {
            applyAllToCatalog();
            emitUpdate({ source: 'server-conflict', orderNumber: safeOrderNo });
            return {
              ok: false,
              conflict: true,
              error: json?.error || 'Товар закончился на складе'
            };
          }
          break;
        }
      } catch (_) {}
    }

    if (endpoint && !serverAcknowledged) {
      return { ok: false, error: 'Не удалось подтвердить списание на складе. Уточните статус заказа перед повторной отправкой.' };
    }

    const deducted = {};
    for (const { code, qty } of movementItems) {
      ledger.deductions[code] = (Number(ledger.deductions[code]) || 0) + qty;
      deducted[code] = qty;
    }
    ledger.committedOrders.push(safeOrderNo);
    if (ledger.committedOrders.length > 100) ledger.committedOrders.shift();
    ledger.movements.unshift({
      timestamp: new Date().toISOString(),
      orderNumber: safeOrderNo,
      type: orderType,
      items: movementItems
    });
    if (ledger.movements.length > 50) ledger.movements.length = 50;
    ledger.updatedAt = new Date().toISOString();
    writeLedger(ledger);

    applyAllToCatalog();
    emitUpdate({ source: 'order', orderNumber: safeOrderNo, deducted });
    if (bc) {
      try { bc.postMessage({ type: 'STOCK_SYNC', orderNumber: safeOrderNo }); } catch (_) {}
    }
    return { ok: true, deducted };
  };

  const resetLocalLedger = () => {
    const fresh = emptyLedger();
    writeLedger(fresh);
    serverItems = null;
    serverMovements = null;
    applyAllToCatalog();
    emitUpdate({ source: 'reset' });
    if (bc) {
      try { bc.postMessage({ type: 'STOCK_SYNC' }); } catch (_) {}
    }
  };

  const importCustomCsv = (csvText, newDate = new Date().toISOString().slice(0, 10)) => {
    const lines = String(csvText || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) throw new Error('Пустой CSV файл');
    const parseLine = (line) => {
      const cells = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = !inQuotes;
        } else if ((ch === ',' || ch === ';') && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    };
    const headers = parseLine(lines[0]);
    const idxCode = headers.indexOf('Code');
    const idxDesc = headers.indexOf('Description');
    const idxStock = headers.indexOf('Free Stock');
    const idxTpPrice = headers.indexOf('Цена ТП');
    const idxRrp = headers.indexOf('РРЦ');
    const idxSpent = headers.indexOf('Расход');
    if (idxCode === -1 || idxStock === -1) {
      throw new Error('Нужны колонки Code и Free Stock');
    }
    const override = {};
    for (let i = 1; i < lines.length; i++) {
      const cols = parseLine(lines[i]);
      const code = (cols[idxCode] || '').trim();
      if (!code) continue;
      const freeStock = Math.max(0, parseInt(cols[idxStock], 10) || 0);
      const spent = idxSpent !== -1 ? Math.max(0, parseInt(cols[idxSpent], 10) || 0) : 0;
      const desc = idxDesc !== -1 ? (cols[idxDesc] || `Товар ${code}`) : (baseTable[code]?.name || `Товар ${code}`);
      const tpPrice = idxTpPrice !== -1 ? (parseInt(cols[idxTpPrice], 10) || 0) : 0;
      const rrpPrice = idxRrp !== -1 ? (parseInt(cols[idxRrp], 10) || 0) : 0;
      const price = tpPrice || rrpPrice || baseTable[code]?.price || 0;
      const lower = desc.toLowerCase();
      const cat = lower.includes('подставка под монитор') || lower.includes('focus station') ? 'Подставки'
        : (lower.includes('коврик') || lower.includes('mouse pad') ? 'Коврики' : 'Кронштейны и модули');
      override[code] = {
        code,
        name: desc,
        category: cat,
        price,
        initialStock: freeStock + spent,
        initialSpent: spent,
        baseFreeStock: freeStock
      };
    }
    const ledger = emptyLedger();
    ledger.stockDate = newDate;
    ledger.customOverride = override;
    ledger.updatedAt = new Date().toISOString();
    writeLedger(ledger);
    applyAllToCatalog();
    emitUpdate({ source: 'csv-import' });
    if (bc) {
      try { bc.postMessage({ type: 'STOCK_SYNC' }); } catch (_) {}
    }
    return Object.keys(override).length;
  };

  const exportCsv = () => {
    const computed = getComputedTable();
    const esc = (v) => {
      const s = String(v ?? '');
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = ['Code,Description,Free Stock,РРЦ,Расход'];
    for (const row of Object.values(computed)) {
      rows.push([esc(row.code), esc(row.name), row.stock, row.price, row.totalSpent].join(','));
    }
    return rows.join('\n');
  };

  const canAddFromStorage = (productId, optionName = '', extraQty = 1) => {
    applyAllToCatalog();
    const store = getStorage();
    let cart = [];
    if (store) {
      try {
        const parsed = JSON.parse(store.getItem('geeknook_cart') || '[]');
        if (Array.isArray(parsed)) cart = parsed;
      } catch (_) {}
    }
    const candidate = [{ id: productId, option: optionName || '', quantity: Math.max(1, parseInt(extraQty, 10) || 1) }];
    const { counts, metaByCode } = expandItems([...cart, ...candidate]);
    const shortages = [];
    for (const [code, reqQty] of counts.entries()) {
      const info = metaByCode.get(code) || { code, available: 0, title: code };
      const vEntry = getComputedTable()[code];
      const maxClient = vEntry?.capped ? MAX_PUBLIC_QTY : info.available;
      if (reqQty > maxClient) {
        shortages.push({ ...info, available: maxClient, requested: reqQty });
      }
    }
    const { counts: candCounts } = expandItems(candidate);
    let minAvailable = Infinity;
    for (const [code] of candCounts.entries()) {
      const entry = getComputedTable()[code];
      minAvailable = Math.min(minAvailable, entry ? entry.stock : 0);
    }
    if (minAvailable === Infinity) minAvailable = 0;
    return {
      ok: shortages.length === 0,
      shortages,
      available: minAvailable,
      error: shortages[0]
        ? (shortages[0].available === 0
          ? 'Товар временно отсутствует на складе'
          : (shortages[0].available <= 5
            ? `Осталось всего ${shortages[0].available} шт. — больше оформить нельзя`
            : 'Превышен доступный остаток на складе для онлайн-заказа'))
        : ''
    };
  };

  const renderCategoryBadge = (cardEl, productId, optionName = '') => {
    if (!cardEl) return;
    applyAllToCatalog();
    const avail = getVariantStock(productId, optionName);
    const btn = cardEl.querySelector('.btn-buy, .btn-card-buy');
    let badge = cardEl.querySelector('.cat-stock-line');
    if (!badge) {
      badge = document.createElement('div');
      badge.className = 'cat-stock-line';
      badge.style.cssText = 'font-size:0.78rem;font-weight:600;margin:8px 0 4px;';
      const footer = cardEl.querySelector('.card-footer, .card-actions, .card-price-row');
      if (footer && footer.parentNode) footer.parentNode.insertBefore(badge, footer);
      else cardEl.appendChild(badge);
    }
    badge.style.color = avail <= 0 ? '#ef4444' : (avail <= 5 ? '#f59e0b' : '#10b981');
    badge.textContent = avail <= 0
      ? '● Нет в наличии'
      : (avail <= 5 ? `● Осталось: ${avail} шт.` : '● В наличии');
    if (btn) {
      btn.disabled = avail <= 0;
      btn.style.opacity = avail <= 0 ? '0.45' : '';
      btn.style.cursor = avail <= 0 ? 'not-allowed' : '';
      const sp = btn.querySelector('span');
      if (sp && !btn.dataset.origLabel) btn.dataset.origLabel = sp.textContent;
      if (sp) sp.textContent = avail <= 0 ? 'Нет в наличии' : (btn.dataset.origLabel || 'В корзину');
    }
  };

  const getVariantMaxOrderQty = (id, option = '') => {
    const bundle = GEEKNOOK_DATA.bundles?.find(b => b.id === id);
    if (bundle) {
      const limits = (bundle.components || []).map(comp => {
        const v = GEEKNOOK_DATA.getVariant(comp.id, comp.option || '');
        if (!v || !Number.isInteger(v.stock) || v.stock <= 0) return 0;
        return v.stockCapped ? MAX_PUBLIC_QTY : v.stock;
      });
      return limits.length ? Math.min(...limits) : 0;
    }
    const v = GEEKNOOK_DATA.getVariant(id, option);
    if (!v || !Number.isInteger(v.stock) || v.stock <= 0) return 0;
    return v.stockCapped ? MAX_PUBLIC_QTY : v.stock;
  };

  GEEKNOOK_DATA.stock = {
    getTable: getComputedTable,
    getAllInventory: () => Object.values(getComputedTable()),
    getByCode: (code) => getComputedTable()[String(code || '').trim()] || null,
    getVariantStock,
    getVariantMaxOrderQty,
    getProductTotalStock,
    getApiEndpoint,
    expandItems,
    canAddFromStorage,
    renderCategoryBadge,
    checkAvailability,
    commitOrder,
    validatePromo: async (code, subtotal = null) => {
      const clean = String(code || '').trim().toUpperCase();
      if (!clean) return { ok: false, error: 'Введите промокод' };
      const local = GEEKNOOK_DATA.getPromoInfo ? GEEKNOOK_DATA.getPromoInfo(clean) : null;
      if (local) {
        const minSub = Number(local.minSubtotal) || 0;
        if (subtotal !== null && minSub > 0 && Number(subtotal) < minSub) {
          return { ok: false, minSubtotal: minSub, error: `Промокод ${local.code} действует от ${minSub} ₽` };
        }
        return {
          ok: true,
          source: 'local',
          code: local.code,
          discountPct: local.discount,
          minSubtotal: minSub,
          label: local.label || `${local.code} (−${local.discount}%)`
        };
      }
      const endpoint = getApiEndpoint();
      if (!endpoint || typeof fetch !== 'function') {
        return { ok: false, error: 'Неверный промокод' };
      }
      try {
        const res = await fetchWithTimeout(`${endpoint}/promo/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'promo_validate',
            code: clean,
            ...(subtotal !== null && subtotal !== undefined ? { subtotal: Math.max(0, Math.round(Number(subtotal) || 0)) } : {})
          })
        }, 6000);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) {
          return { ok: false, error: data.error || 'Неверный или недействительный промокод', minSubtotal: data.minSubtotal || 0 };
        }
        return {
          ok: true,
          source: 'server',
          code: data.code || clean,
          discountPct: Number(data.discountPct) || 0,
          minSubtotal: Number(data.minSubtotal) || 0,
          expiresAt: data.expiresAt || null,
          maxUses: data.maxUses || 0,
          uses: data.uses || 0,
          label: data.label || `${data.code || clean} (−${Number(data.discountPct) || 0}%)`
        };
      } catch (_) {
        return { ok: false, error: 'Не удалось проверить промокод. Попробуйте ещё раз.' };
      }
    },
    hasOrderReceipt,
    applyAllToCatalog,
    syncWithServer,
    resetLocalLedger,
    importCustomCsv,
    exportCsv,
    getMovements: () => serverMovements || readLedger().movements,
    getMeta: () => {
      const ledger = readLedger();
      return {
        stockDate: ledger.stockDate || GEEKNOOK_DATA.stockDate,
        updatedAt: ledger.updatedAt,
        serverConnected,
        isEndpointConfigured: Boolean(getApiEndpoint()),
        hasCustomOverride: Boolean(ledger.customOverride)
      };
    },
    subscribe: (fn) => {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };

  if (typeof window !== 'undefined' && getApiEndpoint()) {
    syncWithServer();
  }
})();

// --- SHARED SITE DISCOUNT & ADDITIVE PROMO CODES ---
GEEKNOOK_DATA.SITE_DISCOUNT_PERCENT = 0;
GEEKNOOK_DATA.PROMO_CODES = {
  'DEVTOOLS10': { discount: 10, label: 'DEVTOOLS10 (−10%)', description: 'Инженерная скидка разработчика' },
  'GEEK10': { discount: 10, label: 'GEEK10 (−10%)', description: 'Приветственная скидка GeekNook' },
  'ДАША': { discount: 10, label: 'ДАША (−10%)', description: 'Специальный промокод команды' },
  'DASHA': { discount: 10, label: 'DASHA (−10%)', description: 'Специальный промокод команды' },
  'FOCUS15': { discount: 15, label: 'FOCUS15 (−15%)', description: 'Дополнительная скидка 15%' },
  'WELCOME5': { discount: 5, label: 'WELCOME5 (−5%)', description: 'Приветственный бонус 5%' },
  'SNAKE5': { discount: 5, label: 'SNAKE5 (−5%)', description: 'Награда за игру «Змейка» на сайте' }
};

GEEKNOOK_DATA.getPromoInfo = (code) => {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return null;
  const entry = GEEKNOOK_DATA.PROMO_CODES[clean];
  return entry ? { code: clean, ...entry } : null;
};

GEEKNOOK_DATA.calcDiscountedUnitPrice = (basePrice, sitePercent = GEEKNOOK_DATA.SITE_DISCOUNT_PERCENT, promoPercent = 0) => {
  const price = Number(basePrice) || 0;
  const sitePct = Math.max(0, Math.min(90, Number(sitePercent) || 0));
  const promoPct = Math.max(0, Math.min(90, Number(promoPercent) || 0));
  const afterSite = sitePct > 0 ? Math.round(price * (100 - sitePct) / 100) : Math.round(price);
  return promoPct > 0 ? Math.round(afterSite * (100 - promoPct) / 100) : afterSite;
};

GEEKNOOK_DATA.formatDiscountBadge = (sitePercent = GEEKNOOK_DATA.SITE_DISCOUNT_PERCENT, promoPercent = 0) => {
  const sitePct = Math.max(0, Number(sitePercent) || 0);
  const promoPct = Math.max(0, Number(promoPercent) || 0);
  if (sitePct > 0 && promoPct > 0) return `−${sitePct}% и ещё −${promoPct}% от акционной цены`;
  if (sitePct > 0) return `-${sitePct}%`;
  if (promoPct > 0) return `−${promoPct}%`;
  return '';
};

if (typeof window !== 'undefined') {
  window.GEEKNOOK_DATA = GEEKNOOK_DATA;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = GEEKNOOK_DATA;
}

// --- CDN & HEADLESS TILDA ASSET NORMALIZER ---
(function normalizeGeekNookAssetUrls() {
  const isExternalHost = typeof window !== 'undefined' && 
    window.location.hostname !== 'localhost' && 
    window.location.hostname !== '127.0.0.1' && 
    window.location.protocol !== 'file:';
  
  const cdn = (typeof window !== 'undefined' && window.GEEKNOOK_CDN_URL) 
    ? window.GEEKNOOK_CDN_URL 
    : (isExternalHost ? 'https://ggrk52.github.io/geeknook-web/' : '');

  if (typeof window !== 'undefined') {
    window.GEEKNOOK_CDN_URL = cdn;
  }

  const prefix = (url) => {
    if (!url || typeof url !== 'string') return url;
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) return url;
    if (!cdn) return url;
    const cleanUrl = url.replace(/^\.?\//, '');
    return cdn.endsWith('/') ? cdn + cleanUrl : cdn + '/' + cleanUrl;
  };

  if (typeof window !== 'undefined') {
    window.getGeekNookAssetUrl = prefix;
  }

  if (!cdn) return;

  // 1. Catalog Products
  ['boards', 'accessories', 'mats'].forEach(cat => {
    if (Array.isArray(GEEKNOOK_DATA[cat])) {
      GEEKNOOK_DATA[cat].forEach(p => {
        if (p.images && Array.isArray(p.images)) {
          p.images = p.images.map(prefix);
        }
        if (p.image) p.image = prefix(p.image);
      });
    }
  });

  if (Array.isArray(GEEKNOOK_DATA.allProducts)) {
    GEEKNOOK_DATA.allProducts.forEach(p => {
      if (p.images && Array.isArray(p.images)) {
        p.images = p.images.map(prefix);
      }
      if (p.image) p.image = prefix(p.image);
    });
  }

  // 2. 3D Configurator Finishes & Addons
  if (GEEKNOOK_DATA.configurator) {
    if (Array.isArray(GEEKNOOK_DATA.configurator.finishes)) {
      GEEKNOOK_DATA.configurator.finishes.forEach(f => { if (f.img) f.img = prefix(f.img); });
    }
    if (Array.isArray(GEEKNOOK_DATA.configurator.addons)) {
      GEEKNOOK_DATA.configurator.addons.forEach(a => { if (a.img) a.img = prefix(a.img); });
    }
  }

  // 3. Bundles
  if (Array.isArray(GEEKNOOK_DATA.bundles)) {
    GEEKNOOK_DATA.bundles.forEach(b => { if (b.image) b.image = prefix(b.image); });
  }

  // 4. Articles
  if (Array.isArray(GEEKNOOK_DATA.articles)) {
    GEEKNOOK_DATA.articles.forEach(a => { if (a.image) a.image = prefix(a.image); });
  }

  // 5. Gallery
  if (Array.isArray(GEEKNOOK_DATA.gallery)) {
    GEEKNOOK_DATA.gallery.forEach(g => { if (g.src) g.src = prefix(g.src); });
  }

  // 6. Client Setups
  if (Array.isArray(GEEKNOOK_DATA.clientSetups)) {
    GEEKNOOK_DATA.clientSetups.forEach(s => { if (s.src) s.src = prefix(s.src); });
  }

  // 7. Production Photos
  if (GEEKNOOK_DATA.production && Array.isArray(GEEKNOOK_DATA.production.photos)) {
    GEEKNOOK_DATA.production.photos.forEach(p => { if (p.src) p.src = prefix(p.src); });
  }
})();

