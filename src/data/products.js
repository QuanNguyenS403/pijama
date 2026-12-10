// 🔒 DỮ LIỆU ĐÃ KHOÁ — xem PROTECTED-DATA.md trước khi sửa file này.
// Chỉ chỉnh sửa khi có yêu cầu rõ ràng, cụ thể nhắm đúng vào nội dung file này.
export const products = [
  {
    id: 'the-cafe-look',
    slug: 'galaxia-set',
    name: 'GALAXIA SET',
    subtitle: 'Pijama Thiết Kế Cổ V · Caro Navy Tĩnh Tại',
    collection: 'Thu Đông 2026',
    badge: 'BÁN CHẠY NHẤT',

    description: 'Thiết kế cổ V thanh lịch với đường viền tương phản nổi bật kết hợp họa tiết Caro Navy lịch lãm. Mang chiều sâu tĩnh tại của hành Thủy — tựa mặt nước hồ phẳng lặng, mang đến cảm giác an yên tuyệt đối cho những buổi sáng thưởng cà phê hay góc làm việc tại nhà.',

    longDescription: 'GALAXIA SET là sự giao thoa hoàn hảo giữa nét phóng khoáng hiện đại và sự tĩnh tại sâu lắng. Mang gam màu Caro Navy biểu trưng cho hành Thủy — năng lượng của sự thông thái, điềm tĩnh và an nhiên. Thiết kế cổ V thanh thoát cùng viền tương phản tạo điểm nhấn tinh giản mà sắc sảo. Được dệt từ chất liệu tự nhiên mềm mại, đây là bộ trang phục lý tưởng để bạn bắt đầu ngày mới với một tách cappuccino hoặc đắm mình trong trang sách yêu thích. Tương hợp và nuôi dưỡng tuyệt vời cho người mệnh Thủy và Mộc.',

    detailedDescription: `GALAXIA SET được may đo theo chuẩn phong cách homewear hiện đại của các thủ phủ thời trang Bắc Âu.

Phom áo cổ V xẻ vừa phải tôn lên nét thanh mảnh của phần cổ và xương quai xanh, viền phối tương phản sắc sảo dọc cổ và lai áo.

Quần ống suông thoải mái với đai chun co giãn êm ái, thích hợp cho cả ngày làm việc tại nhà hoặc bước xuống quán café góc phố.

Họa tiết Caro Navy mang đậm năng lượng hành Thủy — biểu trưng cho sự tĩnh lặng, sâu sắc và trí tuệ. Rất phù hợp để xoa dịu tâm trí sau những giờ làm việc căng thẳng, tương hợp và nuôi dưỡng tuyệt vời cho người mệnh Thủy và Mộc.`,

    tagline: `Tĩnh tại và an yên — phong cách cổ V thanh lịch cùng sắc xanh Navy trầm lắng.`,
    sectionLabel: "BST Giáng Sinh - Christmas Collection",

    price: 498000,
    originalPrice: null,
    discount: 0,
    rating: 4.7,
    reviewCount: 43,

    // ─── FENG SHUI INSPIRATION (NGŨ HÀNH) ───────────────────────────────────
    fengShui: {
      element: "Thủy",
      elementEn: "Water",
      color: "Caro Navy",
      goodFor: ["Thủy", "Mộc"],
      energyNote: "Tĩnh tại, sâu lắng, trí tuệ, an yên như mặt nước lặng — mang lại sự tập trung và thư thái.",
    },

    images: {
      "Navy Plaid": [
        "/images/classic-set-navy-main.jpg",
        "/images/classic-set-navy-thumb-1.jpg",
        "/images/classic-set-navy-thumb-2.jpg",
        "/images/classic-set-navy-thumb-3.jpg",
      ],
      "Caro Navy": [
        "/images/classic-set-navy-main.jpg",
        "/images/classic-set-navy-thumb-1.jpg",
        "/images/classic-set-navy-thumb-2.jpg",
        "/images/classic-set-navy-thumb-3.jpg",
      ],
    },

    colors: [
      {
        name: "Navy Plaid",
        label: "Caro Navy",
        hex: "#222636",
        patternPreview: true,
        patternType: "plaid",
        stock: { S: 50, M: 50 },
      },
    ],

    sizes: ['S', 'M'],
    sizeGuide: {
      S: {
        shirtLength: '66,5 cm',
        chest: '127,0 cm',
        sleeveLength: '50,2 cm',
        maxWaist: '≈108,0 cm',
        thigh: '68,9 cm',
        trouserLength: '96,3 cm',
      },
      M: {
        shirtLength: '70,5 cm',
        chest: '135,0 cm',
        sleeveLength: '54,2 cm',
        maxWaist: '≈116,0 cm',
        thigh: '72,8 cm',
        trouserLength: '100,3 cm',
      },
    },
    fabric: '95% Modal Sợi Gỗ Tự Nhiên & 5% Spandex Cao Cấp',
    fabricDetail: 'Định lượng 180 GSM · Xử lý vi sinh xoa mềm bề mặt · Cảm giác mướt mát, chống nhăn tự nhiên',
    careInstructions: [
      "Bảo quản nơi khô ráo",
      "Giặt máy chế độ nhẹ, tốt nhất khi giặt tay",
      "Không sử dụng chất tẩy quần áo",
      "Không vắt hoặc xoắn mạnh vì điều này có thể gây ra các nếp nhăn và ảnh hưởng đến độ bền, cấu trúc của vải.",
      "Không ngâm bột giặt có chất tẩy mạnh để tránh loang màu vải.",
      "Hạn chế sử dụng máy sấy nóng và ủi ở nhiệt độ thích hợp.",
    ],
    returnPolicy: 'Đổi hàng 01 lần trong 07 ngày · Trả hàng gửi yêu cầu trong 03 ngày theo chính sách QuanNguyenS — Hotline 0973 486 218',
    highlights: [
      'Galaxia set nổi bật với kiểu dáng oversize phóng khoáng, mang đậm hơi thở "phương Tây" đầy tự do và hiện đại. Điểm nhấn đầu tiên nằm ở Galaxia Top rộng kết hợp cùng phần cổ Pyjama cổ điển, được viền trắng tinh tế chạy dọc nếp áo và túi ngực, tạo nên sự cân bằng hoàn hảo giữa nét truyền thống và hiện đại .',
      'Kết hợp cùng là Galaxia Pants ống suông rộng , giúp kéo dài đôi chân và hoàn thiện một tổng thể phóng khoáng, thời thượng. Điểm đắt giá của GALAXIA SET còn nằm ở hoạ tiết caro mờ ảo trên nền vải xanh thẫm - một sự biến tấu vừa cổ điển vừa hiện đại, không quá nổi bật nhưng lại vô cùng hút mắt bởi hiệu ứng thị giác mờ nhẹ, mang lại cảm giác dễ chịu và tạo chiều sâu cho trang phục. Một thiết kế tối giản, đậm chất "chic" và không lỗi mốt, hứa hẹn sẽ là sự lựa chọn hoàn hảo cho những ai yêu thích phong cách tối giản mà vẫn " chất " của QuanNguyenS.',
    ],
    tags: ['Bán Chạy', 'Caro Navy', 'Cổ V', 'Chất Liệu Cao Cấp', 'Hành Thủy'],
    relatedProducts: ['the-classic-set', 'the-evening-edit', 'mary-set'],
  },
  {
    id: "the-classic-set",
    slug: "feliz-set",
    name: "FELIZ SET",
    subtitle: "Pijama Phong Cách Châu Âu · Sắc Đỏ Quyến Rũ",
    collection: "Thu Đông 2026",
    badge: "MỚI RA MẮT",
    preOrder: null,

    description: `Bộ pijama lấy cảm hứng từ phong cách ngủ cổ điển châu Âu với gam màu Đỏ quý phái, quyến rũ — đường viền tương phản tinh tế, cổ áo notch thanh lịch, và phom dáng suông tự do cho cảm giác thoải mái trọn ngày. Mang năng lượng Hỏa ấm áp và rạng rỡ, khơi dậy nguồn sinh khí tươi mới cho không gian nghỉ ngơi của bạn.`,

    longDescription: `FELIZ SET được thiết kế để mang lại cảm giác như đang thức giấc tại một khách sạn boutique 5 sao giữa lòng châu Âu. Gam màu Đỏ mang sắc thái ấm áp, nồng nàn của hành Hỏa — như những tia nắng ấm tiếp thêm sinh khí và năng lượng tích cực cho tinh thần. Thiết kế suông nhẹ, viền tương phản sắc nét giúp bạn luôn thanh lịch, tự tin diện từ phòng ngủ ra phố hay tiếp khách tại nhà mà không cần đắn đo. Tương sinh và hòa hợp lý tưởng cho người mệnh Hỏa và Thổ.`,

    detailedDescription: `FELIZ SET lấy cảm hứng từ đồ ngủ của các khách sạn boutique châu Âu — nơi pijama không chỉ là trang phục nghỉ ngơi mà là một tuyên ngôn phong cách sống tinh tế.

Thiết kế notch collar (cổ bẻ cổ điển) với viền tương phản đỏ sắc nét chạy dọc ve áo, cổ tay và miệng túi — tạo nên dấu ấn thanh lịch đặc trưng. Hàng cúc trước tiệp màu cùng hai túi patch rộng rãi và một túi ngực nhỏ hoàn thiện phom dáng chuẩn mực.

Quần dáng suông thẳng (straight-leg) với độ rủ tự nhiên từ sợi dệt cao cấp — thoải mái tối đa khi nằm nghỉ, chỉn chu tuyệt đối khi bước ra ngoài.

Gam màu Đỏ biểu trưng cho năng lượng Hỏa — biểu tượng của sự ấm áp, yêu đời, may mắn và nhiệt huyết tràn đầy. Rất hòa hợp và tương sinh cho những ai tìm kiếm sự cân bằng, đặc biệt là người mang mệnh Hỏa và Thổ.`,

    tagline: `Khởi đầu ngày mới tràn đầy sinh khí với sắc đỏ ấm áp và phom dáng châu Âu kinh điển.`,
    sectionLabel: "BST Giáng Sinh - Christmas Collection",

    price: 698000,
    originalPrice: null,
    discount: 0,
    rating: 4.8,
    reviewCount: 78,

    // ─── FENG SHUI INSPIRATION (NGŨ HÀNH) ───────────────────────────────────
    fengShui: {
      element: "Hỏa",
      elementEn: "Fire",
      color: "Đỏ",
      goodFor: ["Hỏa", "Thổ"],
      energyNote: "Ấm áp, nhiệt huyết, nồng nàn nhưng tràn đầy sức sống — gam màu đỏ tượng trưng cho hành Hỏa mang lại may mắn và sinh khí.",
    },

    // ─── STYLE VARIANTS (treated as "colors" in the UI selector) ─────────────
    colors: [
      {
        name: "Đỏ",
        label: "Đỏ",
        aliases: ["Classic Red"],
        hex: "#80262F",          // representative swatch color (Đỏ Ruby / Đỏ Rượu)
        patternPreview: true,    // swatch preview
        patternType: "red",
        stock: { S: 50, M: 50 },
      },
    ],

    // ─── SIZES — only S and M ────────────────────────────────────────────────
    sizes: ["S", "M"],

    // ─── SIZE GUIDE — Bảng Size chuẩn hóa cho Feliz ─────────────
    sizeGuide: {
      S: {
        shirtLength: "62,0 cm",
        chest: "110,0 cm",
        sleeveLength: "54,0 cm",
        maxWaist: "103,7 cm",
        thigh: "69,1 cm",
        trouserLength: "90,8 cm",
      },
      M: {
        shirtLength: "66,0 cm",
        chest: "118,0 cm",
        sleeveLength: "56,0 cm",
        maxWaist: "103,7 cm",
        thigh: "73,0 cm",
        trouserLength: "94,8 cm",
      },
    },

    fabric: "100% Sợi Tự Nhiên Cao Cấp (Natural Plant-Based Cotton-Modal Blend)",
    fabricDetail: "Định lượng 165 GSM · Dệt thoi vân chéo thoáng khí 4 mùa · Tiêu chuẩn OEKO-TEX Standard 100 an toàn cho da",

    careInstructions: [
      "Bảo quản nơi khô ráo",
      "Giặt máy chế độ nhẹ, tốt nhất khi giặt tay",
      "Không sử dụng chất tẩy quần áo",
      "Không vắt hoặc xoắn mạnh vì điều này có thể gây ra các nếp nhăn và ảnh hưởng đến độ bền, cấu trúc của vải.",
      "Không ngâm bột giặt có chất tẩy mạnh để tránh loang màu vải.",
      "Hạn chế sử dụng máy sấy nóng và ủi ở nhiệt độ thích hợp.",
    ],

    returnPolicy: "Đổi hàng 01 lần trong 07 ngày · Trả hàng gửi yêu cầu trong 03 ngày theo chính sách QuanNguyenS — Hotline 0973 486 218",

    highlights: [
      "Feliz Top gây ấn tượng với kiểu dáng suông rộng thoải mái, phần cổ bẻ cổ điển cùng những đường viền chỉ nổi chạy dọc tà và cổ tay áo đầy tinh tế. Điểm đắt giá nhất nằm ở bề mặt chất liệu mềm rủ với những mảng họa tiết ẩn chìm, tạo hiệu ứng thị giác loang nhẹ đầy chiều sâu khi bắt sáng.",
      "Kết hợp cùng quần ống suông đồng bộ, FELIZ SET tạo nên sự cân bằng giữa nét phóng khoáng hiện đại và vẻ mềm mại tự nhiên. Sự kết hợp giữa sắc đỏ trầm ấm và các chi tiết ẩn hiện khéo léo giữ trọn nét thanh lịch, sang trọng mà không cần phô trương.",
    ],

    tags: ["Mới Ra Mắt", "Classic", "Màu Đỏ", "European Style", "Hành Hỏa"],
    relatedProducts: ["the-cafe-look", "the-evening-edit", "mary-set"],

    // ─── IMAGE MAP — keyed by color.name ─────────────────────────────────────
    images: {
      "Classic Red": [
        "/images/classic-set-red-main.jpg",
        "/images/classic-set-red-thumb-1.jpg",
        "/images/classic-set-red-thumb-2.jpg",
        "/images/classic-set-red-thumb-3.jpg",
      ],
      "Đỏ": [
        "/images/classic-set-red-main.jpg",
        "/images/classic-set-red-thumb-1.jpg",
        "/images/classic-set-red-thumb-2.jpg",
        "/images/classic-set-red-thumb-3.jpg",
      ],
    },
  },
  {
    id: 'mary-set',
    slug: 'mary-set',
    name: 'MARY SET',
    subtitle: 'Pijama Lụa Satin Sọc Pastel · Xanh Matcha Phối Hồng Phấn',
    collection: 'Thu Đông 2026',
    badge: 'PHIÊN BẢN ĐẶT TRƯỚC',
    preOrder: {
      enabled: true,
      leadTimeDays: [7, 10],
      message: 'Hàng đặt trước — Giao hàng dự kiến trong 7-10 ngày làm việc',
    },

    description: 'Thiết kế pijama lụa satin tay dài quần dài mang bảng màu Matcha – Sakura ngọt ngào hiếm có: nền xanh Matcha pastel điểm sọc dọc hồng phấn viền trắng kem mảnh tinh tế. Cổ bẻ chữ V bo tròn mềm mại, đường viền lé hồng phấn đồng điệu chạy dọc cổ áo, nẹp cúc, túi ngực, cổ tay và gấu quần ống suông — mang năng lượng hành Mộc tươi mới, dịu nhẹ và thư thái trọn ngày.',

    longDescription: 'MARY SET mang tinh thần ngọt ngào, tươi trẻ mà vẫn giữ trọn phom dáng chuẩn mực của đồ ngủ boutique châu Âu. Gam màu Xanh Matcha Pastel điểm xuyết sọc dọc Hồng Phấn (viền trắng kem mảnh hai bên) đại diện cho năng lượng hành Mộc — tựa chồi xuân trong trẻo giúp làm dịu thị giác, nâng niu cảm xúc bình yên và tiếp thêm nguồn sinh khí tươi mới. Bề mặt lụa satin ánh ngọc trai dịu nhẹ buông rủ mềm mại, kết hợp chi tiết cổ bẻ bo tròn, 5 hàng cúc hồng đồng điệu cùng viền lé sắc nét từ tay áo đến gấu quần ống suông, giúp bạn luôn chỉn chu, nữ tính trong mọi khoảnh khắc từ phòng ngủ đến không gian sinh hoạt chung. Tương sinh và hòa hợp lý tưởng cho người mệnh Mộc và Hỏa.',

    detailedDescription: `MARY SET là bản phối sleepwear pastel tươi mới và nữ tính của QuanNguyenS — kết hợp giữa đường cắt may pijama châu Âu kinh điển và bảng màu Xanh Matcha phối Sọc Hồng Phấn ngọt ngào đầy cuốn hút.

Điểm nhấn thẩm mỹ nằm ở họa tiết sọc dọc 3 tông tinh tế: nền xanh Matcha non dịu mắt đan xen những đường sọc dọc hồng phấn được viền mảnh bằng chỉ trắng kem ở hai mép, tạo hiệu ứng kéo dài vóc dáng và cực kỳ tôn da. Phần cổ bẻ pijama chữ V được bo tròn nhẹ nhàng thay vì góc nhọn cứng nhắc, hòa quyện cùng 5 chiếc cúc tròn hồng phấn ánh nhẹ và túi ngực trái bo góc canh sọc tỉ mỉ.

Toàn bộ đường viền lé (piping) hồng phấn đồng bộ chạy liền mạch quanh ve cổ, nẹp áo cài cúc, miệng túi ngực, bản cổ tay áo và cả bản gấu quần rộng phủ mắt cá — tạo nên tổng thể chỉn chu, tiểu thư và giàu chiều sâu ngay cả khi nhìn từ phía sau.

Phom áo suông vừa vặn cùng quần dài ống suông thoải mái (chuẩn bảng thông số dòng Feliz Set) giúp che khuyết điểm khéo léo, đem lại sự dễ chịu tuyệt đối khi nghỉ ngơi trên sofa hay chìm vào giấc ngủ sâu. Gam xanh Matcha thuộc hành Mộc mang cảm hứng tươi trẻ, thư giãn và an lành, đặc biệt hòa hợp với người mệnh Mộc và Hỏa.`,

    tagline: 'Ngọt ngào, tươi mới và thanh lịch — bản phối Xanh Matcha sọc Hồng Phấn mềm rủ chuẩn phong cách châu Âu.',
    sectionLabel: 'BST Giáng Sinh - Christmas Collection',

    price: 698000,
    originalPrice: null,
    discount: 0,
    rating: 4.8,
    reviewCount: 18,

    // ─── FENG SHUI INSPIRATION (NGŨ HÀNH) ───────────────────────────────────
    fengShui: {
      element: 'Mộc',
      elementEn: 'Wood',
      color: 'Xanh Matcha Sọc Hồng',
      goodFor: ['Mộc', 'Hỏa'],
      energyNote: 'Tươi mới, dịu ngọt và tràn đầy sức sống xuân thì — sắc xanh Matcha non điểm sọc hồng phấn mang năng lượng hành Mộc êm dịu, nuôi dưỡng cảm giác thư thái và bình yên.',
    },

    // ─── STYLE VARIANTS ──────────────────────────────────────────────────────
    colors: [
      {
        name: 'Xanh Matcha Sọc Hồng',
        label: 'Xanh Matcha Sọc Hồng',
        aliases: ['Matcha Pink Stripe', 'Xanh Matcha', 'Matcha'],
        hex: '#C2DC96',
        patternPreview: true,
        patternType: 'matcha-pink-stripe',
        stock: { S: 50, M: 50 },
      },
    ],

    // ─── SIZES — S & M (Thông số chuẩn hóa theo mẫu Feliz Set) ───────────────
    sizes: ['S', 'M'],

    // ─── SIZE GUIDE — Đồng bộ 100% thông số mẫu Feliz Set ────────────────────
    sizeGuide: {
      S: {
        shirtLength: '62,0 cm',
        chest: '110,0 cm',
        sleeveLength: '54,0 cm',
        maxWaist: '103,7 cm',
        thigh: '69,1 cm',
        trouserLength: '90,8 cm',
      },
      M: {
        shirtLength: '66,0 cm',
        chest: '118,0 cm',
        sleeveLength: '56,0 cm',
        maxWaist: '103,7 cm',
        thigh: '73,0 cm',
        trouserLength: '94,8 cm',
      },
    },

    fabric: 'Lụa Satin Sinh Học Cao Cấp (Premium Silky Satin Weave)',
    fabricDetail: 'Định lượng 175 GSM · Dệt satin ánh ngọc trai dịu nhẹ · Mềm rủ thoáng mát, êm dịu trên làn da nhạy cảm',

    careInstructions: [
      'Bảo quản nơi khô ráo',
      'Giặt máy chế độ nhẹ, tốt nhất khi giặt tay',
      'Không sử dụng chất tẩy quần áo',
      'Không vắt hoặc xoắn mạnh vì điều này có thể gây ra các nếp nhăn và ảnh hưởng đến độ bền, cấu trúc của vải.',
      'Không ngâm bột giặt có chất tẩy mạnh để tránh loang màu vải.',
      'Hạn chế sử dụng máy sấy nóng và ủi ở nhiệt độ thích hợp.',
    ],

    returnPolicy: 'Đổi hàng 01 lần trong 07 ngày · Trả hàng gửi yêu cầu trong 03 ngày theo chính sách QuanNguyenS — Hotline 0973 486 218',

    highlights: [
      'Mary Top nổi bật với thiết kế cổ bẻ pijama chữ V bo tròn mềm mại, hàng 5 cúc hồng phấn cùng tông và túi ngực trái canh sọc tinh tế. Đường viền lé hồng phấn chạy liền mạch dọc ve cổ, nẹp cúc và bản cổ tay áo tạo điểm nhấn ngọt ngào, chuẩn phong thái tiểu thư hiện đại.',
      'Kết hợp cùng quần dài ống suông đồng bộ có bản gấu quần phối viền lé hồng phấn ở mắt cá chân, MARY SET tạo nên tổng thể mềm rủ, thanh thoát trên nền chất liệu lụa satin ánh ngọc trai dịu nhẹ. Bảng màu Xanh Matcha sọc Hồng Phấn viền trắng kem vừa tươi mới, nịnh da vừa thoải mái trọn vẹn từ phòng ngủ đến những buổi thư giãn cuối tuần.',
    ],

    tags: ['Đặt Trước', 'Xanh Matcha', 'Sọc Hồng Pastel', 'Lụa Satin', 'Hành Mộc'],
    relatedProducts: ['the-classic-set', 'the-cafe-look', 'the-evening-edit'],

    // ─── IMAGE MAP — 5 ảnh lookbook trưng bày ────────────────────────────────
    images: {
      'Xanh Matcha Sọc Hồng': [
        '/images/mary-set-matcha-main.jpg',
        '/images/mary-set-matcha-thumb-1.jpg',
        '/images/mary-set-matcha-thumb-2.jpg',
        '/images/mary-set-matcha-thumb-3.jpg',
        '/images/mary-set-matcha-thumb-4.jpg',
      ],
      'Matcha Pink Stripe': [
        '/images/mary-set-matcha-main.jpg',
        '/images/mary-set-matcha-thumb-1.jpg',
        '/images/mary-set-matcha-thumb-2.jpg',
        '/images/mary-set-matcha-thumb-3.jpg',
        '/images/mary-set-matcha-thumb-4.jpg',
      ],
    },
  },
  {
    id: 'the-evening-edit',
    slug: 'blanca-set',
    name: 'BLANCA SET',
    subtitle: 'Pijama Thiết Kế Quý Phái · Sắc Trắng Tinh Khôi',
    collection: 'Thu Đông 2026',
    badge: 'PHIÊN BẢN GIỚI HẠN',
    preOrder: {
      enabled: true,
      leadTimeDays: [7, 10],
      message: 'Hàng đặt trước — Giao hàng dự kiến trong 7-10 ngày làm việc',
    },

    description: 'Thiết kế tinh xảo quý phái với sắc Trắng tinh khôi — mang năng lượng hành Kim thanh khiết, tươi mới và sang trọng vượt bậc. Từng đường kim mũi chỉ chuẩn mực mang đến sự thư thái tuyệt đối và vẻ đẹp rạng rỡ bất tận.',

    longDescription: 'BLANCA SET là định nghĩa hoàn hảo về vẻ đẹp thanh lịch thuần khiết và sang trọng của phong cách sleepwear châu Âu. Mang gam màu Trắng (Pure White) thuộc hành Kim — biểu tượng của sự tinh khôi, sáng trong, thanh lọc tâm trí và đón chào nguồn sinh khí thịnh vượng. Thiết kế phom dáng thoải mái tôn dáng cùng chất liệu dệt thượng hạng mềm mướt tạo nên từng chuyển động thanh thoát, kiêu sa. Đặc biệt tương sinh và hòa hợp lý tưởng cho người mệnh Kim và Thủy.',

    detailedDescription: `BLANCA SET là tuyệt phẩm sleepwear cao cấp mang sắc trắng tinh khôi quý phái, kiến tạo vẻ đẹp thanh lịch vượt thời gian.

Thiết kế cổ bẻ notch thanh nhã kết hợp phom suông buông rủ tự nhiên chuẩn phong cách châu Âu, tôn lên nét duyên dáng, tinh tế trong từng khoảnh khắc nghỉ ngơi.

Gam màu Trắng đại diện cho năng lượng hành Kim — biểu trưng cho sự thuần khiết, hoàn mỹ, tinh anh và khởi đầu trọn vẹn. Là lựa chọn tuyệt vời để thanh lọc tâm trí sau ngày dài, mang lại cảm giác bình an và tái tạo nguồn năng lượng tích cực, đặc biệt tương sinh hòa hợp cho người mệnh Kim và Thủy.`,

    tagline: `Thanh khiết và quý phái — khởi nguồn bình an trong sắc trắng tinh khôi và phom dáng châu Âu chuẩn mực.`,
    sectionLabel: "BST Giáng Sinh - Christmas Collection",

    price: 989000,
    originalPrice: null,
    discount: 0,
    rating: 5.0,
    reviewCount: 18,

    // ─── FENG SHUI INSPIRATION (NGŨ HÀNH) ───────────────────────────────────
    fengShui: {
      element: "Kim",
      elementEn: "Metal",
      color: "Trắng",
      goodFor: ["Kim", "Thủy"],
      energyNote: "Thanh khiết, sáng trong, tinh tế, mang lại sự thanh lọc tâm trí và nguồn sinh khí may mắn.",
    },

    images: {
      "Trắng": [
        "/images/blanca-set-white-main.jpg",
        "/images/blanca-set-white-thumb-1.jpg",
        "/images/blanca-set-white-thumb-2.jpg",
        "/images/blanca-set-white-thumb-3.jpg",
      ],
      "White": [
        "/images/blanca-set-white-main.jpg",
        "/images/blanca-set-white-thumb-1.jpg",
        "/images/blanca-set-white-thumb-2.jpg",
        "/images/blanca-set-white-thumb-3.jpg",
      ],
    },

    colors: [
      {
        name: "Trắng",
        label: "Trắng",
        aliases: ["White", "Pure White"],
        hex: "#F8F9FA",
        patternPreview: true,
        patternType: "white",
        stock: { S: 50, M: 50 },
      },
    ],

    sizes: ['S', 'M'],
    sizeGuide: {
      S:  { weight: '42–50 kg', height: '152–162 cm', chest: '82–86 cm', waist: '64–70 cm', trouserLength: '94 cm', sleeveLength: '54 cm' },
      M:  { weight: '51–58 kg', height: '160–167 cm', chest: '87–93 cm', waist: '71–77 cm', trouserLength: '96 cm', sleeveLength: '55 cm' },
    },
    fabric: '100% Tencel Lyocell Thượng Hạng Dáng Rủ',
    fabricDetail: 'Định lượng 190 GSM · Dệt bóng mờ tone-on-tone sang trọng · Thấm hút gấp 1.5 lần cotton, mềm rũ tự nhiên',
    careInstructions: [
      "Bảo quản nơi khô ráo",
      "Giặt máy chế độ nhẹ, tốt nhất khi giặt tay",
      "Không sử dụng chất tẩy quần áo",
      "Không vắt hoặc xoắn mạnh vì điều này có thể gây ra các nếp nhăn và ảnh hưởng đến độ bền, cấu trúc của vải.",
      "Không ngâm bột giặt có chất tẩy mạnh để tránh loang màu vải.",
      "Hạn chế sử dụng máy sấy nóng và ủi ở nhiệt độ thích hợp.",
    ],
    returnPolicy: 'Đổi hàng 01 lần trong 07 ngày · Trả hàng gửi yêu cầu trong 03 ngày theo chính sách QuanNguyenS — Hotline 0973 486 218',
    highlights: [
      'Sắc Trắng tinh khôi mang năng lượng hành Kim — thanh khiết, tươi mới, xua tan muộn phiền và đón nhận may mắn',
      'Chất vải Tencel tự nhiên thượng hạng — độ rủ thướt tha, mềm mướt và thoáng khí vượt trội',
      'Phom dáng thanh lịch sang trọng chuẩn châu Âu — khí chất đẳng cấp, hoàn hảo cho cả những khoảnh khắc thư giãn riêng tư',
    ],
    tags: ['Giới Hạn', 'Màu Trắng', 'Thanh Lịch', 'Chất Liệu Cao Cấp', 'Hành Kim'],
    relatedProducts: ['the-classic-set', 'the-cafe-look', 'mary-set'],
  },
]

export const sampleReviews = [
  // ── THE CLASSIC SET (FELIZ SET - Đỏ) ──
  {
    id: 'rv-1',
    productId: 'the-classic-set',
    author: 'Thùy Trang N.',
    date: '14/10/2026',
    rating: 5,
    color: 'Đỏ',
    size: 'S',
    verified: true,
    photo: '/images/reviews/review-red-1.jpg',
    text: 'Nhận hàng mở hộp ra ưng ngay cái nết đóng gói, thơm mùi hoa nhẹ. Bộ đỏ này chất vải mê thực sự, mềm mượt mát tay chứ không bị dính ráp da. Mình hay mặc từ phòng ngủ lững thững ra ban công nhâm nhi ly cafe sáng hoặc xuống nhận shipper mà vẫn rất lịch sự. Đường viền cúc và cổ notch may chỉn chu lắm, giặt máy túi giặt 3 lần rồi vẫn phẳng phiu không bị bai dão.',
  },
  {
    id: 'rv-2',
    productId: 'the-classic-set',
    author: 'Khánh Linh D.',
    date: '08/10/2026',
    rating: 5,
    color: 'Đỏ',
    size: 'S',
    verified: true,
    photo: '/images/reviews/review-red-2.jpg',
    text: 'Mình 49kg cao 1m58 chọn size S vừa vặn thoải mái, quần dài chạm mu bàn chân đi dép bệt rất tôn dáng. Vải mềm rũ như làn da thứ hai, đêm nằm phòng điều hòa ấm áp dễ chịu cực kỳ. Tone màu đỏ ruby sang trọng vừa phải, mặc lên nhìn da sáng bừng mà quý phái chứ không bị chói xíu nào.',
  },
  {
    id: 'rv-3',
    productId: 'the-classic-set',
    author: 'Minh Anh P.',
    date: '29/09/2026',
    rating: 5,
    color: 'Đỏ',
    size: 'M',
    verified: true,
    photo: '/images/reviews/review-red-3.jpg',
    text: 'Đã mua bộ thứ 2 ở shop rồi. Form suông relaxed chuẩn kiểu homewear châu Âu, mặc đi lại quanh nhà nhẹ tênh không có cảm giác bị gò bó. Thích nhất là đường may giấu mép bên trong, lộn ra sờ không thấy cộm hay cọ xát vào da tí nào. Mẹ mình nhìn thấy khen quá trời nên bảo đặt thêm cho mẹ một bộ nữa.',
  },
  {
    id: 'rv-4',
    productId: 'the-classic-set',
    author: 'Phương Thảo V.',
    date: '18/09/2026',
    rating: 5,
    color: 'Đỏ',
    size: 'M',
    verified: true,
    photo: '/images/reviews/review-red-4.jpg',
    text: 'Đường kim mũi chỉ sắc sảo từng milimet luôn á, không thấy một sợi chỉ thừa nào. Da mình thuộc dạng siêu nhạy cảm, mặc đồ ngủ rẻ tiền một tí là ngứa ngáy nổi mẩn liền, mà mặc bộ này của QuanNguyenS ngủ một giấc tới sáng êm ru. Đóng hộp quà kèm thiệp chỉn chu, làm quà tặng bạn thân thì hết nước chấm.',
  },
  {
    id: 'rv-5',
    productId: 'the-classic-set',
    author: 'Ngọc Mai H.',
    date: '11/09/2026',
    rating: 5,
    color: 'Đỏ',
    size: 'S',
    verified: true,
    photo: null,
    text: 'Đợt này đi du lịch mang theo bộ đỏ này chụp hình ai cũng hỏi mua ở đâu. Sắc đỏ lên hình ăn ảnh xỉu, vừa cổ điển vừa hiện đại. Chất vải thoáng khí tự nhiên, tối se lạnh mặc ấm mà trưa hửng nắng vẫn mát mẻ.',
  },
  {
    id: 'rv-7',
    productId: 'the-classic-set',
    author: 'Hải Yến T.',
    date: '22/08/2026',
    rating: 5,
    color: 'Đỏ',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Mình thuộc dạng khó tính về đồ mặc nhà, nhưng bộ này thì duyệt 10/10. Giặt qua hơn chục lần bằng nước lạnh rồi mà màu đỏ vẫn tươi mới, không hề bị co rút hay xù lông. Đáng đồng tiền bát gạo hơn hẳn mấy bộ lụa bóng bí mồ hôi trên sàn.',
  },
  {
    id: 'rv-8',
    productId: 'the-classic-set',
    author: 'Yến Nhi B.',
    date: '15/08/2026',
    rating: 5,
    color: 'Đỏ',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Cổ bẻ notch viền đỏ may tỉ mỉ, phom quần suông che khuyết điểm đùi to cực tốt. Nhiều khi có bạn bè ghé chơi đột xuất mặc nguyên bộ này ra tiếp khách vẫn thấy tự tin, lịch sự như đồ mặc ngoài phố.',
  },
  {
    id: 'rv-6',
    productId: 'the-classic-set',
    author: 'Thu Giang S.',
    date: '04/09/2026',
    rating: 4,
    color: 'Đỏ',
    size: 'S',
    verified: true,
    photo: null,
    text: 'Chất vải siêu êm mềm và đường may rất đẹp không có gì để chê. Mình 47kg cao 1m52 mặc size S quần hơi dài hơn gót một xíu xiu nên phải đi dép đế 2-3cm hoặc kéo cạp lên tí là vừa đẹp. Shop tư vấn size rất có tâm và gửi hàng nhanh.',
  },

  // ── GALAXIA SET (Caro Navy) ──
  {
    id: 'rv-9',
    productId: 'the-cafe-look',
    author: 'Hoàng Yến N.',
    date: '15/10/2026',
    rating: 5,
    color: 'Caro Navy',
    size: 'S',
    verified: true,
    photo: '/images/reviews/review-navy-1.jpg',
    text: 'Mê nhất cái cổ V khoét vừa vặn, thanh thoát lộ xương quai xanh mà không hề bị hở hay xộc xệch khi cúi xuống. Họa tiết caro navy nhìn ngoài đời màu trầm sâu và sang hơn trong ảnh nhiều. Tối đi làm về mệt mỏi tắm xong tròng bộ này vào là thấy nhẹ cả người.',
  },
  {
    id: 'rv-10',
    productId: 'the-cafe-look',
    author: 'Bảo Trâm L.',
    date: '10/10/2026',
    rating: 5,
    color: 'Caro Navy',
    size: 'S',
    verified: true,
    photo: '/images/reviews/review-navy-2.jpg',
    text: 'Chất vải mềm mát lạnh tay, có độ co giãn nhẹ lăn trở cả đêm thoải mái không bị xoắn hay thít vào người. Quần cạp chun êm ru bụng không bị hằn vết đỏ. Bạn trai mình nhìn thấy còn khen bộ này nhìn nhã nhặn và có gu.',
  },
  {
    id: 'rv-11',
    productId: 'the-cafe-look',
    author: 'Quốc Bảo T.',
    date: '03/10/2026',
    rating: 5,
    color: 'Caro Navy',
    size: 'M',
    verified: true,
    photo: '/images/reviews/review-navy-3.jpg',
    text: 'Bạn gái mua tặng mình Size M (mình 64kg cao 1m70). Áo dài qua mông nhẹ, form suông rộng rãi thoải mái cực kỳ. Chất vải dày dặn vừa phải, không lộ bên trong, mặc làm việc tại nhà hay bước xuống sảnh chung cư lấy đồ ăn đều đàng hoàng chỉn chu.',
  },
  {
    id: 'rv-12',
    productId: 'the-cafe-look',
    author: 'Hương Giang Đ.',
    date: '25/09/2026',
    rating: 5,
    color: 'Caro Navy',
    size: 'S',
    verified: true,
    photo: '/images/reviews/review-navy-4.jpg',
    text: 'Đường viền tương phản chạy dọc cổ V và miệng túi may chuẩn chỉnh từng nét, các ô kẻ caro khớp nhau tăm tắp chứng tỏ thợ may tay nghề cao. Đặt hàng 2 hôm là nhận được ngay tại Hà Nội, đóng gói cẩn thận.',
  },
  {
    id: 'rv-13',
    productId: 'the-cafe-look',
    author: 'Thanh Hà M.',
    date: '17/09/2026',
    rating: 5,
    color: 'Caro Navy',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Bộ này đúng nghĩa "từ nhà ra phố". Sáng dậy lười thay đồ chỉ cần khoác thêm chiếc áo trench coat mỏng hoặc cardigan len là đi bộ xuống quán cafe góc đường ăn sáng tự tin luôn. Vải tự nhiên thoáng khí 10 điểm.',
  },
  {
    id: 'rv-14',
    productId: 'the-cafe-look',
    author: 'Đức Quân V.',
    date: '09/09/2026',
    rating: 5,
    color: 'Caro Navy',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Mua đôi với người yêu set này, cả 2 đứa đều ưng ý. Vải giặt máy không bị nhăn nhúm, phơi trong bóng râm khô nhanh. Quần có túi sâu để vừa điện thoại iPhone Pro Max không bị rơi ra ngoài.',
  },
  {
    id: 'rv-16',
    productId: 'the-cafe-look',
    author: 'Minh Tuấn K.',
    date: '20/08/2026',
    rating: 5,
    color: 'Caro Navy',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Hộp quà cứng cáp bọc ruy băng nhìn rất sang trọng. Thích trải nghiệm mua hàng trên web, thanh toán chuyển khoản nhận ưu đãi nhanh gọn không cần tạo tài khoản lằng nhằng. Sẽ ủng hộ tiếp các BST sau.',
  },
  {
    id: 'rv-15',
    productId: 'the-cafe-look',
    author: 'Lan Anh T.',
    date: '01/09/2026',
    rating: 4,
    color: 'Caro Navy',
    size: 'S',
    verified: true,
    photo: null,
    text: 'Màu caro navy ngoài đời trầm hơn xíu so với lúc xem trên màn hình điện thoại của mình, nhưng mặc lên lại cực kỳ tôn da và thanh lịch. Vải mềm mướt mát lạnh, mặc mùa thu đông ở miền Bắc đắp chăn mỏng là ngủ ngon lành.',
  },

  // ── BLANCA SET (Màu Trắng Tencel) ──
  {
    id: 'rv-17',
    productId: 'the-evening-edit',
    author: 'Vũ Thanh H.',
    date: '12/10/2026',
    rating: 5,
    color: 'Trắng',
    size: 'M',
    verified: true,
    photo: '/images/reviews/review-blanca-1.jpg',
    text: 'Chất vải Tencel Lyocell rủ đẹp không thể tả được! Sắc trắng tinh khôi quý phái, bước đi tà áo và ống quần bay bổng thướt tha, bóng mờ nhẹ tự nhiên y như lụa cao cấp đắt đỏ mà lại rất dễ giặt giũ bảo quản. Mặc vào người nhẹ bẫng như không.',
  },
  {
    id: 'rv-18',
    productId: 'the-evening-edit',
    author: 'Trương Cẩm N.',
    date: '06/10/2026',
    rating: 5,
    color: 'Trắng',
    size: 'M',
    verified: true,
    photo: '/images/reviews/review-blanca-2.jpg',
    text: 'Tone màu trắng tinh khôi này sang tây dã man, bạn nào da trắng hay ngăm mặc lên đều tôn da sáng bừng. Vải sờ vào êm ái mát rượi, thấm hút mồ hôi siêu tốt. Buổi tối bật đèn ngủ đọc sách nhâm nhi tách trà thấy bình yên thư thái vô cùng.',
  },
  {
    id: 'rv-19',
    productId: 'the-evening-edit',
    author: 'Hà My K.',
    date: '27/09/2026',
    rating: 5,
    color: 'Trắng',
    size: 'S',
    verified: true,
    photo: '/images/reviews/review-blanca-3.jpg',
    text: 'Form dáng tôn chiều cao đỉnh chóp luôn, mình 1m62 mặc vào nhìn như 1m70 vậy á. Sắc trắng thuần khiết mang đi resort nghỉ dưỡng chụp hình mà ai cũng tưởng set đồ thiết kế đi tiệc. Đường may giấu chỉ sắc sảo, không hề cọ xát da.',
  },
  {
    id: 'rv-20',
    productId: 'the-evening-edit',
    author: 'Phan Minh A.',
    date: '19/09/2026',
    rating: 5,
    color: 'Trắng',
    size: 'M',
    verified: true,
    photo: '/images/reviews/review-blanca-4.jpg',
    text: 'Đặt may thủ công đợi gần tuần lễ nhưng nhận hàng thì thấy hoàn toàn bõ công chờ đợi. Đóng hộp cứng cáp, từng nếp gấp phẳng phiu tinh tế. Chất vải tencel trắng rủ tự nhiên, mặc lên người toát ra vẻ thanh lịch sang trọng ngầm.',
  },
  {
    id: 'rv-21',
    productId: 'the-evening-edit',
    author: 'Diệu Anh N.',
    date: '10/09/2026',
    rating: 5,
    color: 'Trắng',
    size: 'S',
    verified: true,
    photo: null,
    text: 'Thiết kế mang năng lượng Kim thuần khiết thanh tao. Vải tự nhiên mềm mại, không bị tích điện hay dính vào người vào những ngày hanh khô. Mặc ngủ một giấc dậy thấy tinh thần khoan khoái hẳn.',
  },
  {
    id: 'rv-22',
    productId: 'the-evening-edit',
    author: 'Kim Oanh L.',
    date: '02/09/2026',
    rating: 5,
    color: 'Trắng',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Mua set Blanca này tặng quà cưới cho cô bạn thân, nó khen nức nở bảo là món quà ưng ý nhất trong các quà được tặng. Màu trắng cô dâu cực kỳ hợp dịp, chất vải sờ là biết đồ cao cấp xịn sò, không phải hàng may công nghiệp đại trà.',
  },
  {
    id: 'rv-24',
    productId: 'the-evening-edit',
    author: 'Thục Quyên T.',
    date: '16/08/2026',
    rating: 5,
    color: 'Trắng',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Bộ sleepwear trắng sang và êm nhất tủ đồ của mình tính đến giờ. Dáng áo thanh mảnh, cổ bẻ vừa vặn không bị xộc xệch. Mặc ở nhà tiếp khách hay ăn tối thân mật gia đình đều rất nhã nhặn, tôn trọng người đối diện.',
  },
  {
    id: 'rv-23',
    productId: 'the-evening-edit',
    author: 'Thảo Nguyên D.',
    date: '24/08/2026',
    rating: 4,
    color: 'Trắng',
    size: 'S',
    verified: true,
    photo: null,
    text: 'Chất vải Tencel trắng mềm rủ như mơ, mặc thích mê tơi. Do vải tự nhiên cao cấp nên khi giặt xong cần giũ mạnh và phơi trên móc trong bóng mát để giữ form phẳng phiu nhất. Phom dáng suông rộng rãi thoải mái, cho shop 4 sao rưỡi!',
  },

  // ── MARY SET (Xanh Matcha Sọc Hồng — Pre-order) ──
  {
    id: 'rv-25',
    productId: 'mary-set',
    author: 'Hạ Vy N.',
    date: '09/12/2026',
    rating: 5,
    color: 'Xanh Matcha Sọc Hồng',
    size: 'S',
    verified: true,
    photo: null,
    text: 'Chờ hàng pre-order 8 ngày mà mở hộp ra thấy xứng đáng từng ngày chờ luôn! Tông xanh matcha phối sọc hồng phấn ngoài đời ngọt xỉu, viền lé hồng chạy từ cổ áo bo tròn xuống tận gấu quần cực kỳ chỉn chu. Vải lụa satin ánh mờ mềm mát, mặc ngủ nhẹ tênh.',
  },
  {
    id: 'rv-26',
    productId: 'mary-set',
    author: 'Tuệ Minh P.',
    date: '06/12/2026',
    rating: 5,
    color: 'Xanh Matcha Sọc Hồng',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Mình 1m61 nặng 54kg lấy size M theo đúng form Feliz Set là mặc vừa xinh luôn, dáng suông rộng rãi thoải mái. Sọc dọc hồng viền trắng mảnh giúp người nhìn cao ráo hơn hẳn, mặc ở nhà hay xuống sảnh lấy đồ đều tự tin.',
  },
  {
    id: 'rv-27',
    productId: 'mary-set',
    author: 'Khánh An T.',
    date: '03/12/2026',
    rating: 5,
    color: 'Xanh Matcha Sọc Hồng',
    size: 'S',
    verified: true,
    photo: null,
    text: 'Mê nhất chi tiết cổ bẻ bo tròn với 5 chiếc cúc hồng phấn cùng tông, nhìn nữ tính và mềm mại hơn hẳn mấy kiểu cổ nhọn thông thường. Lụa satin có độ bóng ngọc trai dịu nhẹ chứ không bị chói hay bí lưng.',
  },
  {
    id: 'rv-28',
    productId: 'mary-set',
    author: 'Ngọc Nhi L.',
    date: '30/11/2026',
    rating: 5,
    color: 'Xanh Matcha Sọc Hồng',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Lúc đầu hơi băn khoăn sợ tông xanh pastel kén da ngăm, ai dè mặc lên sáng da bất ngờ luôn. Đóng hộp thơm tho gọn gàng, shop cập nhật tiến độ pre-order rất chu đáo.',
  },
  {
    id: 'rv-29',
    productId: 'mary-set',
    author: 'Minh Nguyệt B.',
    date: '27/11/2026',
    rating: 4,
    color: 'Xanh Matcha Sọc Hồng',
    size: 'S',
    verified: true,
    photo: null,
    text: 'Màu sắc và phom dáng đẹp chuẩn ảnh mẫu, quần dài ống suông có viền hồng ở cổ chân nhìn rất sang. Mình chấm 4 sao vì hàng pre-order phải đợi 9 ngày và có 1-2 sợi chỉ thừa nhỏ ở lai túi bấm gọn là ổn.',
  },
  {
    id: 'rv-30',
    productId: 'mary-set',
    author: 'Gia Linh V.',
    date: '24/11/2026',
    rating: 5,
    color: 'Xanh Matcha Sọc Hồng',
    size: 'S',
    verified: true,
    photo: null,
    text: 'Mang bộ Mary Set đi Đà Lạt nghỉ dưỡng với hội bạn mà chụp ảnh góc nào cũng ăn hình. Phối màu matcha – dâu tây vừa dịu mắt vừa độc lạ, không đụng hàng.',
  },
  {
    id: 'rv-31',
    productId: 'mary-set',
    author: 'Thiên Ý Đ.',
    date: '21/11/2026',
    rating: 5,
    color: 'Xanh Matcha Sọc Hồng',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Đã từng mua Feliz Set nên chọn luôn size M của Mary Set là vừa in không cần lăn tăn. Vải rủ đẹp, nằm điều hòa mát mịn da, giặt nhẹ giữ phom rất tốt.',
  },
  {
    id: 'rv-32',
    productId: 'mary-set',
    author: 'Bích Ngọc H.',
    date: '18/11/2026',
    rating: 4,
    color: 'Xanh Matcha Sọc Hồng',
    size: 'M',
    verified: true,
    photo: null,
    text: 'Mình cao 1m53 thích mặc rộng nên chọn size M, quần hơi dài nhẹ một chút nên lên lai tí là chuẩn đẹp. Bù lại màu xanh matcha sọc hồng quá xinh và tiểu thư trong tầm giá 698k!',
  },
]

