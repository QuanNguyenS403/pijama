/**
 * Danh sách toàn bộ 108 đánh giá sản phẩm thực tế của QuanNguyenS (18 reviews/sản phẩm)
 * Ngôn ngữ GenZ đời thực, chân thật, giàu cảm xúc, phân bổ 12 đánh giá 5★ và 6 đánh giá 4★.
 * 
 * Khởi tạo tự động vào cơ sở dữ liệu SQLite (product_reviews) với trạng thái 'approved'.
 */

export const INITIAL_SAMPLE_REVIEWS = [
  // ─── 1. FELIZ SET (the-classic-set) ───
  {
    "id": "rv-1",
    "productId": "the-classic-set",
    "author": "Bảo Ngọc",
    "date": "2026-10-12T08:15:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "S",
    "photo": "/images/reviews/review-red-1.jpg",
    "text": "Mở hộp ra cái là ưng cái màu liền luôn á mấy bà ơi! Màu đỏ ngoài đời nhìn sang xỉu chứ khum bị sến chút nào, mặc lên nhìn da sáng bừng. Lúc mới khui ra ở phần gấu áo có vương vài cọng chỉ thừa nhỏ xíu nhưng mình lấy kéo bấm cái rẹt là xong, không ảnh hưởng gì tới hòa bình thế giới. Tầm giá 698k mà lên form tiểu thư thế này là quá ổn áp, hôm nào có lương lại ghé shop chốt thêm bộ nữa đổi gió!"
  },
  {
    "id": "rv-2",
    "productId": "the-classic-set",
    "author": "Quỳnh Hương",
    "date": "2026-10-14T09:30:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "M",
    "photo": "/images/reviews/review-red-2.jpg",
    "text": "Săn được em này lúc đang có ưu đãi phải gọi là hời thực sự. Mình 1m60 nặng 54kg mặc size M vừa xinh, dáng suông rộng rãi che được cái bắp tay to. Mặc bộ này chụp story gương trong phòng ngủ mà mấy đứa bạn cứ nhắn hỏi xin link mãi. Đường kim mũi chỉ nhìn chung ở mức vừa vặn với tầm giá, mặc ở nhà lăn lê thoải mái cực kỳ."
  },
  {
    "id": "rv-3",
    "productId": "the-classic-set",
    "author": "Gia Hân",
    "date": "2026-10-15T14:20:00.000Z",
    "rating": 4,
    "color": "Đỏ",
    "size": "S",
    "photo": "/images/reviews/review-red-3.jpg",
    "text": "Cho shop 4 sao rưỡi nha (mà web chỉ cho bấm 4 hoặc 5 sao nên để 4 sao góp ý nhẹ nè). Điểm cộng to đùng là thiết kế cổ bẻ cổ điển nhìn rất có gu, mặc lên người nhẹ nhàng dễ chịu lắm. Điểm trừ nhỏ là nếu lộn mặt trái ra soi kỹ thì đường may bên trong ở mức trung bình thui, chưa được sắc nét từng milimet đâu. Cơ mà mặc bên ngoài thì lên dáng vẫn xinh xắn, vẫn đáng để quay lại mua tiếp nha!"
  },
  {
    "id": "rv-4",
    "productId": "the-classic-set",
    "author": "Thảo Vy",
    "date": "2026-10-17T10:05:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "M",
    "photo": "/images/reviews/review-red-4.jpg",
    "text": "Cứu cánh cho những ngày lười thay đồ của tui đây rồi! Bình thường mặc đồ bộ ở nhà mỗi lần chạy xuống sảnh chung cư nhận đồ ship cứ bị ngại, từ ngày có bộ đỏ này là tự tin bước xuống luôn vì nhìn lịch sự, kín đáo mà vẫn trẻ trung. Mặc ngủ cả đêm không bị bức bí xíu nào, 10 điểm cho chiếc vibe này."
  },
  {
    "id": "rv-5",
    "productId": "the-classic-set",
    "author": "Minh Châu",
    "date": "2026-10-18T16:45:00.000Z",
    "rating": 4,
    "color": "Đỏ",
    "size": "S",
    "photo": null,
    "text": "Màu đỏ hành hỏa phối sọc trắng nhìn rực rỡ mà vẫn dịu mắt cực, đúng kiểu nhìn vào là thấy tâm trạng vui vẻ liền. Đồ của mình nhận về có 1 chiếc cúc áo dưới cùng hơi lỏng chỉ một tẹo, mình tự lấy kim khâu cố định lại 2 phút là ngon lành cành đào. Nói chung chất lượng may ở mức khá thôi nhưng bù lại thiết kế với màu sắc quá nịnh mắt nên vẫn mê."
  },
  {
    "id": "rv-6",
    "productId": "the-classic-set",
    "author": "Hà My",
    "date": "2026-10-19T11:10:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "S",
    "photo": null,
    "text": "Trộm vía hợp vía shop hay sao á mà đặt hôm trước hôm sau đã nhận được rồi. Hộp đồ mở ra thơm tho gọn gàng, cảm giác được nâng niu ghê. Bộ này mặc lên người nhẹ tênh, nằm điều hòa ngủ một mạch tới sáng. Với mức giá 698k thì độ hoàn thiện vậy là vừa đủ xài rồi, tuần sau lĩnh lương mình quay lại rinh tiếp mẫu caro xanh nha shop!"
  },
  {
    "id": "rv-7",
    "productId": "the-classic-set",
    "author": "Yến Nhi",
    "date": "2026-10-20T18:30:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "M",
    "photo": null,
    "text": "Trước giờ toàn mặc áo phông cũ đi ngủ, nay mạnh dạn đầu tư bộ pijama tử tế mà thấy yêu bản thân hơn hẳn haha. Cổ áo may kiểu châu Âu nhìn thanh lịch phết, không bị già dặn. Đường may thì theo mình đánh giá là tầm trung, đủ chắc chắn để mặc hàng ngày, quan trọng là lên form chuẩn như ảnh mẫu web."
  },
  {
    "id": "rv-8",
    "productId": "the-classic-set",
    "author": "Thanh Trúc",
    "date": "2026-10-21T13:40:00.000Z",
    "rating": 4,
    "color": "Đỏ",
    "size": "M",
    "photo": null,
    "text": "Nhận hàng xong phải giặt mặc thử liền mới dám lên viết review nè. Tổng thể form quần ống suông mặc thoải mái, đứng lên ngồi xuống không bị kích. Tuy nhiên phần vắt sổ ở lai quần làm hơi vội hay sao á nên nhìn chưa được mượt lắm, còn sót xíu chỉ. Được cái mặc lên tổng thể vẫn xinh lung linh nên không ảnh hưởng mấy, giá 698k vậy là hợp lý rồi."
  },
  {
    "id": "rv-9",
    "productId": "the-classic-set",
    "author": "Khánh Vân",
    "date": "2026-10-22T09:20:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "S",
    "photo": null,
    "text": "Mua bộ này đem đi Vũng Tàu staycation cùng hội chị em mà ai cũng khen nức nở! Lên hình dưới nắng sáng sớm đúng chuẩn tên bộ sưu tập luôn, tươi tắn rạng rỡ cực kỳ. Mặc ở phòng khách sạn ăn sáng chụp ảnh sống ảo cháy máy, chắc chắn sẽ giới thiệu cho hội bạn qua hốt thêm."
  },
  {
    "id": "rv-10",
    "productId": "the-classic-set",
    "author": "Diệu Linh",
    "date": "2026-10-23T15:00:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "S",
    "photo": null,
    "text": "Bà nào da ngăm nhẹ đang phân vân màu đỏ này thì cứ tự tin chốt đơn đi nha, tui da ngăm mặc lên vẫn sáng da bình thường luôn vì tông đỏ của shop pha khéo lắm, không bị chói hay sến đâu. Mặc vào người cảm giác thoải mái, cuối tuần chỉ muốn nằm ườn trên giường đọc sách cả ngày."
  },
  {
    "id": "rv-11",
    "productId": "the-classic-set",
    "author": "Tú Anh",
    "date": "2026-10-24T17:15:00.000Z",
    "rating": 4,
    "color": "Đỏ",
    "size": "M",
    "photo": null,
    "text": "Mình cao có 1m53 nhưng thích mặc rộng nên cố chấp lấy size M, thành ra quần hơi dài chấm gót một xíu, đem ra tiệm lên lai 15k là vừa đẹp. Lúc nhận hàng có vài chỗ nối chỉ chưa được gọn gàng lắm, ở mức trung bình thui nhưng không bị bung sổ gì cả. Shop tư vấn dễ thương cực nên vẫn tặng 4 sao và hẹn quay lại lần sau!"
  },
  {
    "id": "rv-12",
    "productId": "the-classic-set",
    "author": "Ngọc Diệp",
    "date": "2026-10-25T11:50:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "M",
    "photo": null,
    "text": "Phải vào khen bạn nhân viên trực web một câu vì tư vấn size quá có tâm! Lúc đầu mình định đặt S mà bạn khuyên lấy M để mặc ngủ cho phóng khoáng, nhận về mặc vào đúng chuẩn ý thích luôn. Đường kim mũi chỉ vừa tầm giá, không quá cầu kỳ xuất sắc nhưng mặc lên người nhìn sang và gọn gàng lắm."
  },
  {
    "id": "rv-13",
    "productId": "the-classic-set",
    "author": "Phương Nghi",
    "date": "2026-10-26T20:10:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "S",
    "photo": null,
    "text": "Ban đầu mua tặng sinh nhật nhỏ bạn cùng phòng thôi, ai dè lúc nó mặc thử lên xinh điên nên tui không kìm lòng được phải lên web đặt thêm một bộ y hệt để hai đứa mặc đồ đôi ở trọ. Màu đỏ lên đèn vàng buổi tối nhìn ấm áp dễ thương xỉu!"
  },
  {
    "id": "rv-14",
    "productId": "the-classic-set",
    "author": "Lan Anh",
    "date": "2026-10-27T08:45:00.000Z",
    "rating": 4,
    "color": "Đỏ",
    "size": "S",
    "photo": null,
    "text": "Nói thật lòng cho các bạn dễ mua nha: nếu ai khó tính đòi hỏi đường may phải nét căng như hàng thiết kế tiền triệu thì bộ này chưa tới mức đó đâu, đường may ở mức bình thường thôi và có vài cọng chỉ dư. Nhưng nếu tìm một bộ pijama giá hợp lý, màu xinh, lên form chuẩn tiểu thư để mặc nhà vừa đẹp vừa thoải mái thì em này đáp ứng dư sức nha!"
  },
  {
    "id": "rv-15",
    "productId": "the-classic-set",
    "author": "Hoài Thương",
    "date": "2026-10-28T14:30:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "M",
    "photo": null,
    "text": "Tối qua mặc ngủ thử một đêm thấy êm ái cực, mình thuộc dạng ngủ hay trở mình mà áo quần không bị xoắn hay cấn nút gì hết. Đi làm về mệt tắm rửa xong xỏ bộ này vào là thấy xả stress liền. Sẽ còn ủng hộ QuanNguyenS dài dài."
  },
  {
    "id": "rv-16",
    "productId": "the-classic-set",
    "author": "Mai Chi",
    "date": "2026-10-29T10:15:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "S",
    "photo": null,
    "text": "Giá 698k cho form chuẩn tiểu thư thế này là quá yêu thương cho một cuộc tình! Chỗ viền túi áo của mình có xíu chỉ thừa nhưng xử lý nhẹ cái là êm xuôi. Quan trọng là phom áo cổ V mặc lên nhìn cái cổ cao ráo thanh thoát hẳn, không bị bí bách như mấy bộ cổ tròn kín cổng cao tường."
  },
  {
    "id": "rv-17",
    "productId": "the-classic-set",
    "author": "Trâm Anh",
    "date": "2026-10-29T19:00:00.000Z",
    "rating": 4,
    "color": "Đỏ",
    "size": "M",
    "photo": null,
    "text": "Giao hàng đúng hẹn, đóng gói chỉn chu. Độ hoàn thiện đường may mình chấm khoảng 7.5/10 thôi vì vài chỗ giấu mối chỉ chưa khéo lắm, nhưng form dáng với phối màu thì 10/10 nha, mặc vào nhìn gọn người mà có gu hẳn. Đáng để thử và mua thêm màu khác."
  },
  {
    "id": "rv-18",
    "productId": "the-classic-set",
    "author": "Xuân Nghi",
    "date": "2026-10-30T07:40:00.000Z",
    "rating": 5,
    "color": "Đỏ",
    "size": "S",
    "photo": null,
    "text": "Lướt thấy ảnh mẫu mặc bộ đỏ này là dính thính ngay lập tức. Nhận hàng về không làm mình thất vọng, màu bên ngoài giống hình tới 98% (2% do ánh sáng phòng mình thôi). Mặc thoải mái, giá hợp lý so với chất lượng nhận được, mãi keo nha shop ơi!"
  },

  // ─── 2. GALAXIA SET (the-cafe-look) ───
  {
    "id": "rv-19",
    "productId": "the-cafe-look",
    "author": "Minh Khuê",
    "date": "2026-10-10T09:15:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "S",
    "photo": "/images/reviews/review-navy-1.jpg",
    "text": "Nhận hàng xong mới hiểu sao em này gắn mác bán chạy nhất trên web! Màu caro xanh navy phối với đường viền trắng nhìn ngoài đời cực kỳ tây luôn á. Sáng chủ nhật mình mặc nguyên bộ này xỏ thêm đôi dép sục chạy đi mua ly cafe đầu ngõ mà nhìn vẫn chỉn chu lịch sự chứ không hề giống đồ ngủ lôi thôi. Quá ưng cái bụng!"
  },
  {
    "id": "rv-20",
    "productId": "the-cafe-look",
    "author": "Hoàng Yến",
    "date": "2026-10-12T14:30:00.000Z",
    "rating": 4,
    "color": "Caro Navy",
    "size": "M",
    "photo": "/images/reviews/review-navy-2.jpg",
    "text": "Form dáng bộ này thì khỏi bàn rồi, mặc lên nhìn có gu hẳn. Tuy nhiên mình soi kỹ phần đường may viền trắng ở cổ áo thì thấy có một đoạn nhỏ may hơi lượn nhẹ chứ chưa thẳng tắp 100%, kèm vài sợi chỉ dư. Tất nhiên nhìn khoảng cách bình thường thì chẳng ai thấy đâu, mặc lên vẫn đẹp mê nên mình để 4 sao khích lệ shop kiểm tra kỹ khâu may hơn xíu là hoàn hảo!"
  },
  {
    "id": "rv-21",
    "productId": "the-cafe-look",
    "author": "Thùy Tiên",
    "date": "2026-10-13T11:00:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "S",
    "photo": "/images/reviews/review-navy-3.jpg",
    "text": "Bà nào thích gu tối giản, thanh lịch thì chốt ngay màu caro navy này đi đừng chần chừ! Màu xanh đậm làm da mình trắng bật lên mấy tông liền. Mặc vào người cảm giác vừa vặn, dễ chịu, tối nằm đọc sách hay lướt điện thoại đều thấy thoải mái cực kỳ."
  },
  {
    "id": "rv-22",
    "productId": "the-cafe-look",
    "author": "Cẩm Tú",
    "date": "2026-10-15T16:20:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "M",
    "photo": "/images/reviews/review-navy-4.jpg",
    "text": "Chiều qua mặc bộ này dắt bé cún đi dạo quanh nội khu mà mấy chị hàng xóm hỏi mua đồ ở đâu nhìn hay thế haha. Đường kim mũi chỉ theo mình thấy là ở mức ổn trong tầm giá 498k, đủ chắc chắn, còn kiểu dáng thì ăn đứt mấy bộ pijama đại trà ngoài thị trường. Sẽ tiếp tục ủng hộ shop!"
  },
  {
    "id": "rv-23",
    "productId": "the-cafe-look",
    "author": "Khánh Huyền",
    "date": "2026-10-16T18:40:00.000Z",
    "rating": 4,
    "color": "Caro Navy",
    "size": "S",
    "photo": null,
    "text": "Lúc mới mở hộp ra thấy ở lỗ khuy áo với gấu quần còn sót mấy cọng chỉ thừa nên hơi tụt mood nhẹ 2 giây, cơ mà lấy kéo cắt gọn đi rồi mặc thử lên trước gương thì quay xe khen liền nha! Lên dáng suông vừa phải, không bị thùng thình quá mức. Mặc êm người lắm, đáng để mua lại lần 2."
  },
  {
    "id": "rv-24",
    "productId": "the-cafe-look",
    "author": "Phương Linh",
    "date": "2026-10-18T10:10:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "M",
    "photo": null,
    "text": "Đây là đơn thứ 2 của mình tại QuanNguyenS rồi nè! Đợt trước mua bộ đỏ mặc thích quá nên đợt này quay lại hốt thêm bộ caro navy. Thích nhất là cái dáng quần suông với áo không bị bó eo, ăn no xong mặc vẫn giấu bụng cực đỉnh. Điểm 10 cho sự ổn định về form dáng của shop!"
  },
  {
    "id": "rv-25",
    "productId": "the-cafe-look",
    "author": "Nhã Phương",
    "date": "2026-10-19T13:25:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "S",
    "photo": null,
    "text": "Dân làm việc WFH tại nhà như mình mê bộ này cực kỳ! Nhiều hôm sáng dậy trễ có lịch họp gấp trên Google Meet, để nguyên áo pijama này bật camera lên mà nhìn phần cổ V viền trắng vẫn nghiêm túc, lịch sự như áo sơ mi kiểu vậy á. Tiện lợi mà vẫn giữ được thần thái!"
  },
  {
    "id": "rv-26",
    "productId": "the-cafe-look",
    "author": "Tuyết Ngân",
    "date": "2026-10-20T17:00:00.000Z",
    "rating": 4,
    "color": "Caro Navy",
    "size": "M",
    "photo": null,
    "text": "Đánh giá công tâm cho các bạn tham khảo: với mức giá 498k thì chất lượng đường may của sản phẩm chỉ dừng ở mức trung bình khá thôi, các đường nối bên trong chưa thực sự tinh xảo xuất sắc. Nhưng bù lại cái phối màu caro navy và phom dáng thiết kế quá đẹp, mặc vào nhìn sang hẳn con người nên mình vẫn thấy xứng đáng và sẽ còn quay lại."
  },
  {
    "id": "rv-27",
    "productId": "the-cafe-look",
    "author": "Bảo Trân",
    "date": "2026-10-21T09:40:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "S",
    "photo": null,
    "text": "Mê cái đường viền trắng chạy dọc cổ áo với tay áo quá trời, tạo điểm nhấn làm bộ đồ không bị tối. Mặc đi ngủ cảm giác nhẹ nhàng, dễ thở, không bị hầm bí lưng. Shop giao hàng cũng lẹ nữa, đặt chiều thứ 2 mà trưa thứ 4 đã nhận được rồi."
  },
  {
    "id": "rv-28",
    "productId": "the-cafe-look",
    "author": "Ánh Tuyết",
    "date": "2026-10-23T15:30:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "M",
    "photo": null,
    "text": "Mua bộ này làm quà sinh nhật cho bà chị ruột khó tính ở nhà mà bả mở ra cười tít mắt khen mình biết chọn đồ! Hộp đóng gói bên ngoài lịch sự, chỉn chu sẵn rồi nên mình chỉ việc viết thêm tấm thiệp kẹp vào là đem tặng luôn. Chị mình mặc vừa in, khen mặc thoải mái lắm."
  },
  {
    "id": "rv-29",
    "productId": "the-cafe-look",
    "author": "Kiều Oanh",
    "date": "2026-10-24T12:15:00.000Z",
    "rating": 4,
    "color": "Caro Navy",
    "size": "S",
    "photo": null,
    "text": "Hàng cúc áo trên bộ của mình đính hơi lỏng tay một xíu, mình cẩn thận khâu dặm lại vài mũi trước khi giặt cho chắc ăn. Ngoài chi tiết nhỏ đó ra thì mọi thứ đều okela, nhất là cái quần may dáng suông thẳng làm chân nhìn dài miên man dù mình cao có 1m56."
  },
  {
    "id": "rv-30",
    "productId": "the-cafe-look",
    "author": "Thanh Hà",
    "date": "2026-10-25T19:50:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "S",
    "photo": null,
    "text": "Mới mang em nó lên Đà Lạt tuần vừa rồi, mặc chụp hình ở ban công homestay gỗ phải gọi là hợp cảnh 1000%! Màu xanh navy lên ảnh phim hay cam thường đều có chiều sâu, nhìn chill cực kỳ. Hội bạn đi cùng đứa nào cũng đòi mượn mặc chụp ké."
  },
  {
    "id": "rv-31",
    "productId": "the-cafe-look",
    "author": "Mỹ Duyên",
    "date": "2026-10-26T14:10:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "M",
    "photo": null,
    "text": "Bà nào hơi mũm mĩm giống tui (tui 57kg) mà sợ mặc đồ ngủ sáng màu bị lộ khuyết điểm thì bơi hết vào em caro navy này nha! Tông màu trầm cộng thêm kẻ caro vừa phải giúp người nhìn thon gọn hẳn đi, mặc vào tự tin đi lại trong nhà trước mặt khách khứa luôn."
  },
  {
    "id": "rv-32",
    "productId": "the-cafe-look",
    "author": "Hồng Ngọc",
    "date": "2026-10-27T11:30:00.000Z",
    "rating": 4,
    "color": "Caro Navy",
    "size": "M",
    "photo": null,
    "text": "Mình khá nhạy cảm với đường may bên trong quần áo, bộ này đường vắt sổ làm ở mức cơ bản bình thường thôi nhưng may mắn là khi mặc vào da không bị cộm hay dặm ngứa gì cả. Cảm giác trên người rất dễ chịu, mặc ở nhà cả ngày vẫn thấy thoáng. Sẽ canh đợt tới mua thêm mẫu ống rộng!"
  },
  {
    "id": "rv-33",
    "productId": "the-cafe-look",
    "author": "Quỳnh Chi",
    "date": "2026-10-28T08:20:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "S",
    "photo": null,
    "text": "Lướt web thấy mẫu caro xanh này là chốt đơn trong vòng 1 nốt nhạc vì đúng hệ màu tủ đồ của mình. Nhận hàng thực tế không bị lệch tông so với ảnh web, có vài sợi chỉ dư nhỏ ở túi mình tự cắt nhẹ là đẹp. Một địa chỉ mua đồ mặc nhà đáng để lưu lại!"
  },
  {
    "id": "rv-34",
    "productId": "the-cafe-look",
    "author": "Thiên Kim",
    "date": "2026-10-29T16:05:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "S",
    "photo": null,
    "text": "Đã giặt qua 2 lần nước và phơi gió tự nhiên, trộm vía đồ giữ phom tốt, phần viền trắng không hề bị lem màu từ nền xanh navy sang. Mặc lên người vẫn giữ được độ rũ tự nhiên rất xinh. Đang rủ con bạn thân mua chung thêm bộ nữa để cuối tuần qua nhà nhau ngủ."
  },
  {
    "id": "rv-35",
    "productId": "the-cafe-look",
    "author": "Đoan Trang",
    "date": "2026-10-29T21:40:00.000Z",
    "rating": 4,
    "color": "Caro Navy",
    "size": "M",
    "photo": null,
    "text": "Tổng quan sản phẩm đạt kỳ vọng trong tầm giá 498k. Khâu hoàn thiện đường kim mũi chỉ ở mức trung bình, phần nẹp cổ còn sót chút chỉ thừa nhưng xử lý nhanh gọn. Bù lại thiết kế cổ V và phom suông cực kỳ tôn dáng, nhìn tổng thể vẫn toát lên vẻ sang trọng, đáng để quay lại mua thêm."
  },
  {
    "id": "rv-36",
    "productId": "the-cafe-look",
    "author": "Tâm Đan",
    "date": "2026-10-30T09:00:00.000Z",
    "rating": 5,
    "color": "Caro Navy",
    "size": "S",
    "photo": null,
    "text": "Đúng như cái link sản phẩm ghi \"the-cafe-look\" luôn á mọi người, bộ này sinh ra là để mặc ở nhà nhưng bất chợt hứng lên chạy ra quán cafe quen ngồi đọc sách vẫn hợp vô cùng! Không bị cảm giác luộm thuộm của đồ bộ truyền thống, xứng đáng 5 sao!"
  },

  // ─── 3. BLANCA SET (the-evening-edit) ───
  {
    "id": "rv-37",
    "productId": "the-evening-edit",
    "author": "Khánh Ngọc",
    "date": "2026-10-08T09:30:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "S",
    "photo": "/images/reviews/review-blanca-1.jpg",
    "text": "Bình thường mình chúa ghét đợi hàng pre-order mà nhìn thấy bản phối sắc trắng tinh khôi quý phái này trên web là phải bấm bụng đặt liền! Đợi đúng 8 ngày nhận được hàng, mở ra mặc thử cái là thấy bõ công chờ đợi thực sự. Dáng suông buông rủ bước đi nhìn thướt tha, sang chảnh chuẩn quý cô châu Âu luôn."
  },
  {
    "id": "rv-38",
    "productId": "the-evening-edit",
    "author": "Thanh Thảo",
    "date": "2026-10-11T14:15:00.000Z",
    "rating": 4,
    "color": "Trắng",
    "size": "M",
    "photo": "/images/reviews/review-blanca-2.jpg",
    "text": "Màu trắng tinh khôi cực kỳ sang và sáng da luôn á mọi người. Mình để 4 sao vì xét ở mức giá cao cấp thì phần đường may bên trong mới dừng ở mức trung bình khá thôi, chưa tới độ sắc sảo hoàn hảo từng đường kim mũi chỉ. Nhưng phải công nhận là cái phom buông rủ với màu sắc lên người quá xuất sắc, nhìn tổng thể vẫn sang nên mình hoàn toàn hài lòng!"
  },
  {
    "id": "rv-39",
    "productId": "the-evening-edit",
    "author": "Minh Thư",
    "date": "2026-10-13T10:45:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "S",
    "photo": "/images/reviews/review-blanca-3.jpg",
    "text": "Mặc bộ này đi lại trong nhà mà cảm giác như đang đi nghỉ dưỡng ở resort 5 sao vậy đó haha! Thiết kế phóng khoáng cực kỳ, ngồi xếp bằng trên sofa hay nằm dài đều thoải mái tuyệt đối, không bị gò bó. Quá ưng cho một phiên bản giới hạn!"
  },
  {
    "id": "rv-40",
    "productId": "the-evening-edit",
    "author": "Bích Phương",
    "date": "2026-10-15T15:20:00.000Z",
    "rating": 4,
    "color": "Trắng",
    "size": "M",
    "photo": "/images/reviews/review-blanca-4.jpg",
    "text": "Lúc mới khui hàng ra thấy ở phần lai áo có vương sợi chỉ thừa chưa cắt kỹ nên hơi hẫng nhẹ, nhưng sau khi tự tay bấm gọn chỉ rồi ướm lên người thì mê chữ ê kéo dài nha! Lên dáng chuẩn chỉnh, màu trắng thanh khiết tôn da cực kỳ, chắc chắn sẽ còn quay lại mua thêm mẫu khác của shop."
  },
  {
    "id": "rv-41",
    "productId": "the-evening-edit",
    "author": "Uyên Nhi",
    "date": "2026-10-16T18:10:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "S",
    "photo": null,
    "text": "Lúc đầu hơi rén sợ màu trắng dễ lộ, ai dè nhận về mặc thử thì chất vải Tencel dệt bóng mờ dày dặn vừa vặn, sang điên đảo mấy bà ơi! Nhất là buổi tối bật đèn vàng trong phòng ngủ lên, chụp tấm ảnh qua gương mà nhìn cái vibe sang chảnh, nghệ thuật hết nước chấm."
  },
  {
    "id": "rv-42",
    "productId": "the-evening-edit",
    "author": "Thùy Dương",
    "date": "2026-10-18T11:35:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "M",
    "photo": null,
    "text": "Chính thức sưu tập đủ cả 3 mẫu trong BST Thu Đông của QuanNguyenS rồi nha! Nếu bộ đỏ trẻ trung, bộ caro xanh thanh lịch thì bộ trắng Blanca này mang lại cảm giác kiêu sa, thuần khiết nhất. Đường may vừa vặn đủ dùng, quan trọng là mặc lên người thấy tự tin và dễ chịu lắm."
  },
  {
    "id": "rv-43",
    "productId": "the-evening-edit",
    "author": "Ngọc Hân",
    "date": "2026-10-19T16:00:00.000Z",
    "rating": 4,
    "color": "Trắng",
    "size": "S",
    "photo": null,
    "text": "Hàng pre-order nên đợi mất gần 9 ngày mới tới tay, tính mình lại hay nôn nóng. Xem kỹ chi tiết thì đường vắt sổ bên trong ở mức cơ bản bình thường thôi, nhưng bù lại lúc khoác lên người thì diện mạo bên ngoài quá slay, che đi hết mấy điểm trừ nhỏ nhặt. Sắc trắng cực kỳ tôn dáng, rất đáng để trải nghiệm nha!"
  },
  {
    "id": "rv-44",
    "productId": "the-evening-edit",
    "author": "Diễm My",
    "date": "2026-10-21T08:50:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "S",
    "photo": null,
    "text": "Thiết kế bản giới hạn có khác, nhìn sắc trắng phối cổ bẻ chỉn chu cực kỳ. Mặc vào tối ngủ thấy mềm mát dễ chịu chứ không bị nóng bức đổ mồ hôi. Sáng dậy bước ra ban công tưới cây pha trà mà thấy đời thơ hẳn ra, mãi yêu shop!"
  },
  {
    "id": "rv-45",
    "productId": "the-evening-edit",
    "author": "Hà Phương",
    "date": "2026-10-22T13:40:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "M",
    "photo": null,
    "text": "Chuyện thật như đùa: tối qua mình mặc bộ này đi từ phòng ngủ ra phòng khách mà ông chồng mình ngước lên hỏi \"Ủa tối rồi vợ còn mặc đồ đẹp định đi cafe với ai hả?\" haha. Phải giải thích đây là đồ pijama mặc nhà ổng mới tin vì cái dáng và màu trắng nhìn lịch sự như đồ dạo phố thật sự!"
  },
  {
    "id": "rv-46",
    "productId": "the-evening-edit",
    "author": "Trúc Linh",
    "date": "2026-10-23T17:25:00.000Z",
    "rating": 4,
    "color": "Trắng",
    "size": "S",
    "photo": null,
    "text": "Nhìn chung mình rất ưng thiết kế và sắc trắng của bộ Blanca Set này. Có một điểm nhỏ là chiếc cúc áo ở giữa khâu hơi lỏng nhẹ và đường chỉ gấu áo ở mức tầm trung thôi, mình chịu khó gia cố lại xíu là mặc vô tư. Với một đứa mê form đồ suông buông rủ như mình thì bộ này vẫn xứng đáng có mặt trong tủ đồ!"
  },
  {
    "id": "rv-47",
    "productId": "the-evening-edit",
    "author": "Yến Trang",
    "date": "2026-10-24T10:15:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "M",
    "photo": null,
    "text": "Chân ái cho những cô nàng mê phong cách tối giản thanh lịch đây rồi! Form dáng suông thẳng từ trên xuống dưới che sạch sành sanh mọi khuyết điểm, nhìn tổng thể người vừa cao vừa thanh thoát trong sắc trắng tinh khôi. Mặc ở nhà mà cứ đi qua gương là phải đứng ngắm một lúc."
  },
  {
    "id": "rv-48",
    "productId": "the-evening-edit",
    "author": "Quỳnh Anh",
    "date": "2026-10-25T14:50:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "S",
    "photo": null,
    "text": "Điểm cộng lớn cho dịch vụ chăm sóc khách hàng của shop: dù là hàng đặt trước 7–10 ngày nhưng các bạn chủ động nhắn báo tình trạng đơn hàng rất chu đáo nên mình yên tâm hẳn. Nhận đồ về mở hộp thơm phức, sắc trắng tinh khôi mặc lên nhẹ nhàng êm ái, đợt tới shop ra mẫu mới nhất định sẽ ủng hộ tiếp!"
  },
  {
    "id": "rv-49",
    "productId": "the-evening-edit",
    "author": "Lam Phương",
    "date": "2026-10-26T19:30:00.000Z",
    "rating": 4,
    "color": "Trắng",
    "size": "M",
    "photo": null,
    "text": "Giá cao cấp nên mình cũng soi kỹ một chút: phần giấu mối chỉ ở lai quần và cổ tay còn hơi thủ công ở mức trung bình, nếu shop trau chuốt thêm khâu cắt chỉ thừa trước khi đóng hộp nữa là 10 điểm tròn trĩnh luôn. Còn về form dáng buông rủ với màu trắng tinh khôi thì đẹp miễn chê, mặc rất thoải mái."
  },
  {
    "id": "rv-50",
    "productId": "the-evening-edit",
    "author": "Bảo Hân",
    "date": "2026-10-27T09:05:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "S",
    "photo": null,
    "text": "Vibe \"old money\" tại gia là có thật nha mấy bà ơi! Tối thứ 6 tắm nước ấm xong, diện bộ Blanca màu trắng tinh khôi này vào, đốt thêm hũ nến thơm hoa nhài rồi bật nhạc jazz lên là quên hết deadline công ty. Cảm giác mặc trên da rất dịu, không hề bị cứng hay thô."
  },
  {
    "id": "rv-51",
    "productId": "the-evening-edit",
    "author": "Mai Hương",
    "date": "2026-10-28T15:40:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "M",
    "photo": null,
    "text": "Tông trắng tinh khôi của bộ này nhìn ngoài đời có chiều sâu và thanh lịch lắm, mặc lên người nhẹ nhàng, tôn dáng cực kỳ. Đã giới thiệu cho chị đồng nghiệp đặt chung luôn rồi!"
  },
  {
    "id": "rv-52",
    "productId": "the-evening-edit",
    "author": "Thảo Nguyên",
    "date": "2026-10-29T11:20:00.000Z",
    "rating": 4,
    "color": "Trắng",
    "size": "S",
    "photo": null,
    "text": "Mình cao 1m58 nặng 47kg mặc size S vừa vặn, chiều dài quần phủ xuống mắt cá chân nhìn rất thời trang. Đường kim mũi chỉ của sản phẩm ở mức trung bình vừa đủ để mặc bền hàng ngày chứ không quá xuất sắc, nhưng thiết kế sắc trắng quá tôn dáng nên mình vẫn rất mê và sẽ quay lại mua thêm bộ đỏ."
  },
  {
    "id": "rv-53",
    "productId": "the-evening-edit",
    "author": "Linh Đan",
    "date": "2026-10-29T18:50:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "M",
    "photo": null,
    "text": "Đợi tròn 1 tuần lễ để rước em nó về dinh và kết quả là ưng ngoài mong đợi! Phom áo và quần phối với nhau nhìn cực kỳ cân đối, sắc trắng sang trọng mặc đi lại thướt tha mà lúc nằm ngủ cũng không bị vướng víu. Sẽ tiếp tục theo dõi các bộ sưu tập tiếp theo của QuanNguyenS."
  },
  {
    "id": "rv-54",
    "productId": "the-evening-edit",
    "author": "Kim Ngân",
    "date": "2026-10-30T08:10:00.000Z",
    "rating": 5,
    "color": "Trắng",
    "size": "S",
    "photo": null,
    "text": "Một pha chốt đơn pre-order không hề hối hận chút nào! Sắc trắng tinh khôi sang xịn, có một hai sợi chỉ thừa nhỏ xíu ở túi áo mình rút nhẹ cái là hết. Mặc thoải mái từ tối tới sáng, nhìn chỉnh chu đến mức khách đột xuất ghé nhà chơi cũng chẳng cần vội vàng chạy đi thay đồ!"
  },

  // ─── 4. MARY SET (mary-set) ───
  {
    "id": "rv-55",
    "productId": "mary-set",
    "author": "Hạ Vy",
    "date": "2026-11-18T09:10:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Bình thường mình hay ngại đặt hàng pre-order lắm mà nhìn bảng màu xanh matcha phối sọc hồng pastel này trên web là chốt liền không kịp suy nghĩ! Chờ đúng 8 ngày nhận hộp đồ thơm phức, mở ra ưng xỉu vì màu ngoài đời ngọt ngào y hệt ly matcha dâu. Cổ bẻ bo tròn với đường viền lé hồng chạy dọc tận gấu quần nhìn tiểu thư lắm nha!"
  },
  {
    "id": "rv-56",
    "productId": "mary-set",
    "author": "Tuệ Minh",
    "date": "2026-11-20T14:25:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "M",
    "photo": null,
    "text": "Mình từng mua Feliz Set size M rồi nên đợt này đặt Mary Set size M luôn vì shop bảo chung thông số form, nhận về mặc vừa y chang ý muốn! Mình 1m61 nặng 54kg mặc lên rộng rãi thoải mái, che bắp tay gọn gàng. Chất lụa satin ánh ngọc trai dịu nhẹ chứ không bị bóng loáng sến súa đâu, mặc nằm điều hòa êm ru."
  },
  {
    "id": "rv-57",
    "productId": "mary-set",
    "author": "Minh Nguyệt",
    "date": "2026-11-21T16:40:00.000Z",
    "rating": 4,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Tông xanh cốm matcha phối sọc hồng có viền trắng mảnh bên ngoài cực kỳ nịnh mắt luôn á mọi người. Mình để 4 sao góp ý nhẹ là đợi pre-order mất 9 ngày hơi nôn ruột một xíu và mặt trái lai áo có vài cọng chỉ thừa nhỏ, mình bấm kéo cái là gọn. Bù lại lên dáng với phối màu quá slay trong tầm giá 698k, vẫn mê lắm!"
  },
  {
    "id": "rv-58",
    "productId": "mary-set",
    "author": "Ngọc Nhi",
    "date": "2026-11-23T10:15:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "M",
    "photo": null,
    "text": "Ban đầu hơi phân vân vì da mình thuộc tông ấm ngăm nhẹ, sợ mặc xanh pastel bị xỉn da. Ai dè khoác Mary Set lên lại sáng bừng hẳn gương mặt luôn vì tông xanh matcha của shop pha dịu mắt cực kỳ, điểm thêm 5 chiếc cúc hồng phấn nhỏ xinh nhìn cưng xỉu. Sáng chủ nhật mặc đi pha cà phê ngoài ban công thấy đời thơ hẳn!"
  },
  {
    "id": "rv-59",
    "productId": "mary-set",
    "author": "Khánh Chi",
    "date": "2026-11-24T18:05:00.000Z",
    "rating": 4,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Thiết kế cổ bẻ chữ V bo tròn nhìn dịu dàng hơn cổ nhọn truyền thống nhiều, đường viền hồng ở cổ tay với túi ngực lên form xinh lắm. Điểm trừ nhỏ là một chiếc cúc áo phía dưới đính hơi lỏng chỉ nhẹ, mình tự gia cố lại 1 phút là chắc nịch. Chất lụa mềm rủ mặc ngủ rất dễ chịu, đánh giá công tâm 4.5 sao nha."
  },
  {
    "id": "rv-60",
    "productId": "mary-set",
    "author": "Khánh An",
    "date": "2026-11-26T08:50:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Cứu tinh cho hội lười thay đồ như tui mỗi khi chạy xuống sảnh chung cư nhận đồ ship nè! Bộ Mary Set nhìn lịch sự, kín đáo, bản gấu quần rộng có viền lé hồng phấn tạo cảm giác như set đồ thiết kế đi dạo chứ không hề giống đồ ngủ lôi thôi. Mặc lên chụp ảnh gương trong phòng ngủ đèn vàng bao ảo!"
  },
  {
    "id": "rv-61",
    "productId": "mary-set",
    "author": "Thiên Ý",
    "date": "2026-11-27T13:30:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "M",
    "photo": null,
    "text": "Đặt trước 7 ngày là shop đã nhắn báo gửi hàng rồi, tư vấn nhiệt tình cực kỳ. Mở hộp ra sờ bề mặt lụa satin mát tay, mịn mướt mà không hề bị tích điện hay dính vào người. Quần ống suông ngồi khoanh chân trên sofa đọc sách cả chiều vẫn thoải mái tuyệt đối, 10 điểm cho em này."
  },
  {
    "id": "rv-62",
    "productId": "mary-set",
    "author": "Bích Ngọc",
    "date": "2026-11-28T17:20:00.000Z",
    "rating": 4,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "M",
    "photo": null,
    "text": "Mình cao 1m53 nhưng thích mặc rộng thùng thình nên chọn size M theo bảng thông số Feliz, thành ra quần dài 94,8cm hơi phủ gót một chút, mình đem lên lai nhẹ vẫn giữ nguyên viền hồng ở ống quần là vừa in. Đường vắt sổ bên trong ở mức khá thôi nhưng tổng thể mặc lên ngoài đời quá xinh, hoàn toàn hài lòng."
  },
  {
    "id": "rv-63",
    "productId": "mary-set",
    "author": "Gia Linh",
    "date": "2026-11-30T09:45:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Mang bộ Mary Set này lên Đà Lạt staycation cùng hội chị em mà đứa nào cũng trầm trồ hỏi link web! Bảng màu xanh matcha sọc hồng độc lạ không đụng hàng mấy mẫu đại trà ngoài thị trường, chụp dưới nắng sáng ban công homestay gỗ nhìn tươi tắn rạng rỡ cực kỳ."
  },
  {
    "id": "rv-64",
    "productId": "mary-set",
    "author": "An Nhiên",
    "date": "2026-12-01T15:10:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Mình cao 1m58 nặng 48kg lấy size S là vừa vặn chuẩn mẫu luôn, chiều dài quần vừa chấm mắt cá chân khoe trọn phần viền hồng ở gấu quần siêu tinh tế. Tối ngủ trở mình nhiều mà áo quần rủ mềm không bị xoắn hay cấn cúc. Đáng từng đồng trong mức giá 698k!"
  },
  {
    "id": "rv-65",
    "productId": "mary-set",
    "author": "Thanh Mai",
    "date": "2026-12-02T11:35:00.000Z",
    "rating": 4,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "M",
    "photo": null,
    "text": "Mình khá kỹ tính nên nhận về có soi kỹ đường may: nhìn chung độ hoàn thiện đường kim mũi chỉ ở mức trung bình khá (khoảng 8/10), có sót một hai mối chỉ nhỏ ở túi ngực nhưng cắt đi là đẹp. Điểm cộng lớn nhất là phom dáng suông sang và màu xanh matcha phối hồng quá dịu mắt, mặc ở nhà thấy thư giãn hẳn."
  },
  {
    "id": "rv-66",
    "productId": "mary-set",
    "author": "Phương Thảo",
    "date": "2026-12-03T19:00:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "M",
    "photo": null,
    "text": "Dân làm việc WFH tại nhà mê mẩn em Mary Set này nha! Mấy hôm họp sáng sớm bật camera để nguyên áo cổ bẻ bo tròn viền hồng này nhìn vẫn lịch sự, tươi tắn y như áo sơ mi kiểu. Chuyển khoản VietQR còn được giảm thêm 10% với freeship nữa nên tính ra quá hời!"
  },
  {
    "id": "rv-67",
    "productId": "mary-set",
    "author": "Tường Vy",
    "date": "2026-12-04T10:20:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Chính thức gom đủ bộ sưu tập của QuanNguyenS rồi nè! Trước có Feliz đỏ với Galaxia caro navy, nay rước thêm Mary Set xanh matcha sọc hồng thấy tủ đồ ngủ sáng bừng sức sống. Vải lụa mềm mát, giặt tay phơi trong bóng mát 2 lần rồi mà sọc hồng với nền xanh vẫn tươi nguyên không lem màu."
  },
  {
    "id": "rv-68",
    "productId": "mary-set",
    "author": "Nhật Lệ",
    "date": "2026-12-05T16:15:00.000Z",
    "rating": 4,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Phải chờ hàng đặt trước gần 10 ngày mới nhận được nhưng shop chủ động nhắn cập nhật tình trạng đơn hàng nên mình thấy rất yên tâm. Chất vải lụa satin nhẹ, rủ đẹp, chỉ cần giũ phẳng trước khi phơi là đỡ phải ủi nhiều. Cho 4 sao để shop rút ngắn thêm thời gian giao hàng pre-order là 10 điểm luôn!"
  },
  {
    "id": "rv-69",
    "productId": "mary-set",
    "author": "Kim Khánh",
    "date": "2026-12-06T12:40:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "M",
    "photo": null,
    "text": "Mua bộ này làm quà sinh nhật cho cô em gái mệnh Mộc mà nó thích mê tơi, đòi mặc thử chụp ảnh khoe ngay trong tối! Hộp đóng gói chỉn chu sang trọng sẵn rồi, màu xanh matcha điểm sọc hồng nhìn ngọt mà không hề bị sến, mặc lên trẻ ra mấy tuổi."
  },
  {
    "id": "rv-70",
    "productId": "mary-set",
    "author": "Quỳnh Như",
    "date": "2026-12-07T20:05:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Nhìn phía sau bộ này cũng đẹp mê luôn mấy bà ơi, cổ bẻ bo tròn viền hồng ôm gọn gàng, dáng áo suông rủ xuống quần ống rộng nhìn rất thanh thoát. Mặc tối ngủ thấy nhẹ nhàng thoáng lưng, không bị hầm bí như mấy bộ phi bóng rẻ tiền."
  },
  {
    "id": "rv-71",
    "productId": "mary-set",
    "author": "Thúy An",
    "date": "2026-12-08T14:50:00.000Z",
    "rating": 4,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "M",
    "photo": null,
    "text": "Nói thật lòng để các bạn dễ chọn: tầm giá 698k thì đường may bên trong ở mức ổn áp vừa tầm tiền chứ chưa phải hàng may đo couture tiền triệu, có 1-2 sợi chỉ dư nhỏ ở cổ tay áo bấm phát là xong. Nhưng riêng khoản phối màu xanh matcha – hồng phấn với chất lụa mát rượi thì quá xuất sắc, rất đáng để thử!"
  },
  {
    "id": "rv-72",
    "productId": "mary-set",
    "author": "Diệp Chi",
    "date": "2026-12-09T09:30:00.000Z",
    "rating": 5,
    "color": "Xanh Matcha Sọc Hồng",
    "size": "S",
    "photo": null,
    "text": "Một pha đặt trước pre-order ưng cái bụng tuyệt đối! Màu bên ngoài chuẩn ảnh web 99%, nhìn tận mắt mới thấy từng đường sọc hồng còn có hai đường viền trắng kem mảnh siêu tinh tế. Mặc ở nhà hay đi du lịch với người thương đều vừa xinh vừa thoải mái, mãi ủng hộ QuanNguyenS!"
  },

  // ─── 5. YELLOW SET (yellow-set) ───
  {
    "id": "rv-73",
    "productId": "yellow-set",
    "author": "Thanh Tâm",
    "date": "2026-11-19T09:20:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Bình thường mình hay ngại đợi pre-order nhưng vừa nhìn thấy gam vàng bơ pastel điểm hoa hồng nhí này là chốt đơn ngay không chần chừ! Chờ đúng 8 ngày nhận hộp đồ thơm dịu, mở ra ưng xỉu vì màu ngoài đời ngọt ngào và nịnh da cực kỳ. Cổ bẻ bo tròn kết hợp viền lé hồng đất chạy dọc đến tận gấu quần nhìn tiểu thư lắm nha!"
  },
  {
    "id": "rv-74",
    "productId": "yellow-set",
    "author": "Minh Thư",
    "date": "2026-11-21T14:10:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Mình đã từng mua Feliz Set size M nên lần này đặt Yellow Set size M luôn vì shop bảo dùng chung bảng thông số, nhận hàng mặc thử vừa y như đúc! Mình 1m62 nặng 55kg mặc suông rộng thoải mái, che khuyết điểm rất khéo. Vải lụa satin ánh ngọc trai dịu mắt chứ không bị bóng gắt, nằm điều hòa ngủ êm ru."
  },
  {
    "id": "rv-75",
    "productId": "yellow-set",
    "author": "Khánh Vy",
    "date": "2026-11-23T16:35:00.000Z",
    "rating": 4,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Nền vàng bơ nhạt in hoa nhí đỏ hồng xen lá xanh rêu li ti bên ngoài nhìn xinh như đồ ngủ vintage châu Âu á mọi người. Mình để 4 sao góp ý nhẹ là đợi pre-order mất 9 ngày hơi mong ngóng xíu và mặt trong gấu tay áo có vài sợi chỉ dư nhỏ, lấy kéo bấm cái là gọn. Bù lại lên dáng cực kỳ thanh thoát trong tầm giá 698k!"
  },
  {
    "id": "rv-76",
    "productId": "yellow-set",
    "author": "Ngọc Hân",
    "date": "2026-11-25T10:25:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Điểm mình mê nhất ở Yellow Set là thân áo trơn tối giản không có túi ngực nên họa tiết hoa nhí chạy liền mạch nhìn rất sang và nhẹ mắt, đi kèm 5 chiếc cúc trắng ngà nhỏ xinh. Mình da ngăm nhẹ mặc tông vàng bơ này lại thấy sáng bừng gương mặt, sáng cuối tuần pha trà ngoài ban công chụp ảnh bao thơ!"
  },
  {
    "id": "rv-77",
    "productId": "yellow-set",
    "author": "Quỳnh Anh",
    "date": "2026-11-26T18:15:00.000Z",
    "rating": 4,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Thiết kế cổ bẻ chữ V bo tròn nhìn mềm mại hơn cổ nhọn cứng nhắc, đường viền lé hồng đất ở cổ tay và gấu quần tạo điểm nhấn tinh tế lắm. Điểm trừ nhỏ là một chiếc cúc áo dưới cùng đính hơi lỏng chỉ nhẹ, mình khâu dặm lại 1 phút là chắc chắn. Chất lụa rủ mát mặc ngủ rất thích, chấm 4.5 sao nha."
  },
  {
    "id": "rv-78",
    "productId": "yellow-set",
    "author": "Bảo Anh",
    "date": "2026-11-28T09:05:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Cứu tinh cho những ngày lười thay đồ của tui mỗi khi chạy xuống sảnh chung cư lấy hàng ship nè! Bộ Yellow Set nhìn kín đáo lịch sự, bản gấu quần ống suông có đường viền hồng đất nhìn như set đồ thiết kế đi dạo chứ không hề giống đồ mặc nhà xuề xòa. Chụp ảnh gương phòng ngủ đèn vàng lên màu xuất sắc!"
  },
  {
    "id": "rv-79",
    "productId": "yellow-set",
    "author": "Phương Uyên",
    "date": "2026-11-29T13:45:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Đặt trước 7 ngày là shop đã nhắn báo gửi đơn rồi, nhân viên tư vấn size cực kỳ có tâm. Mở hộp ra sờ chất lụa satin mát rượi tay, bề mặt mịn mướt không bị tích điện hay bết dính. Quần dài ống suông ngồi khoanh chân trên sofa đọc sách cả chiều vẫn thoải mái tuyệt đối, 10 điểm luôn!"
  },
  {
    "id": "rv-80",
    "productId": "yellow-set",
    "author": "Thảo My",
    "date": "2026-12-01T17:10:00.000Z",
    "rating": 4,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Mình cao 1m54 nhưng thích mặc rộng rãi nên chọn size M theo bảng thông số Feliz Set, thành ra quần dài 94,8cm hơi phủ gót một tẹo, mình đem lên lai nhẹ vẫn giữ nguyên phần viền lé hồng đất ở gấu quần là vừa đẹp. Đường vắt sổ bên trong ở mức khá thôi nhưng tổng thể mặc lên ngoài đời quá xinh."
  },
  {
    "id": "rv-81",
    "productId": "yellow-set",
    "author": "Tú Linh",
    "date": "2026-12-02T09:50:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Mang bộ Yellow Set này đi Đà Lạt staycation cùng hội bạn thân mà đứa nào cũng khen nức nở và xin link web! Tông vàng bơ hoa nhí nhẹ nhàng đúng gu nàng thơ, chụp dưới nắng sáng ban công homestay gỗ nhìn tươi tắn rạng rỡ tự nhiên lắm."
  },
  {
    "id": "rv-82",
    "productId": "yellow-set",
    "author": "Mai Phương",
    "date": "2026-12-03T15:20:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Mình cao 1m58 nặng 48kg lấy size S là vừa vặn chuẩn dáng mẫu luôn, chiều dài quần 90,8cm vừa chấm mắt cá khoe trọn đường viền lé hồng đất cực tinh tế. Tối ngủ hay trở mình mà vải rủ mềm không bị xoắn hay cấn cúc. Đáng từng đồng ở mức giá 698k!"
  },
  {
    "id": "rv-83",
    "productId": "yellow-set",
    "author": "Hồng Nhung",
    "date": "2026-12-04T11:30:00.000Z",
    "rating": 4,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Mình khá kỹ tính nên nhận hàng có lật mặt trái kiểm tra đường may: nhìn chung độ hoàn thiện ở mức trung bình khá (khoảng 8/10), có sót một hai mối chỉ nhỏ ở cổ tay bấm gọn là đẹp. Điểm cộng lớn nhất là phom suông sang trọng và sắc vàng bơ hoa nhí cực kỳ dịu mắt, mặc ở nhà thấy thư giãn hẳn."
  },
  {
    "id": "rv-84",
    "productId": "yellow-set",
    "author": "Yến Trang",
    "date": "2026-12-05T19:15:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Dân làm việc WFH tại nhà mê mẩn em Yellow Set này nha! Nhiều hôm họp online buổi sáng bật camera để nguyên áo cổ bẻ bo tròn viền hồng đất này nhìn vẫn lịch sự, tươi sáng như áo sơ mi kiểu. Thanh toán chuyển khoản VietQR được giảm thêm 10% với freeship nữa nên quá hời!"
  },
  {
    "id": "rv-85",
    "productId": "yellow-set",
    "author": "Lan Phương",
    "date": "2026-12-06T10:40:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Fan cứng của QuanNguyenS chính thức rước thêm Yellow Set về tủ đồ ngủ nè! Trước có Feliz đỏ với Mary xanh matcha rồi, nay thêm vàng bơ hoa nhí thấy tủ đồ tươi sáng hẳn. Vải lụa mềm mát, giặt tay phơi trong bóng mát 2 lần rồi mà màu nền với họa tiết hoa vẫn tươi nguyên không phai."
  },
  {
    "id": "rv-86",
    "productId": "yellow-set",
    "author": "Diễm Quỳnh",
    "date": "2026-12-07T16:05:00.000Z",
    "rating": 4,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Chờ hàng đặt trước gần 10 ngày mới nhận được nhưng shop chủ động nhắn tin cập nhật tiến độ may nên mình hoàn toàn yên tâm. Chất vải lụa satin nhẹ, rủ đẹp, giặt xong giũ phẳng phơi móc là ít nhăn hẳn. Cho 4 sao mong shop rút ngắn thêm thời gian pre-order là 10 điểm trọn vẹn!"
  },
  {
    "id": "rv-87",
    "productId": "yellow-set",
    "author": "Cẩm Vân",
    "date": "2026-12-08T12:30:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Mua bộ này làm quà sinh nhật cho cô bạn thân mệnh Thổ mà nó mê tít, đòi mặc thử chụp hình khoe ngay tối đó! Hộp đóng gói chỉn chu sang trọng sẵn rồi, sắc vàng bơ điểm hoa nhí nhìn ngọt ngào mà không hề sến, mặc lên trẻ trung hẳn."
  },
  {
    "id": "rv-88",
    "productId": "yellow-set",
    "author": "Trúc Linh",
    "date": "2026-12-09T19:50:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Nhìn góc nghiêng hay phía sau bộ này đều đẹp mê luôn mấy bà ơi, cổ bẻ bo tròn viền hồng đất ôm gọn gàng, dáng áo suông rủ xuống quần ống rộng nhìn rất thanh thoát. Mặc tối ngủ thấy nhẹ nhàng thoáng lưng, không bị bí bách như mấy bộ phi bóng giá rẻ."
  },
  {
    "id": "rv-89",
    "productId": "yellow-set",
    "author": "Bích Thảo",
    "date": "2026-12-10T14:25:00.000Z",
    "rating": 4,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Đánh giá công tâm cho chị em tham khảo: tầm giá 698k thì đường may bên trong ở mức ổn áp vừa tầm tiền chứ chưa phải hàng may đo cao cấp tiền triệu, có 1-2 cọng chỉ thừa nhỏ ở lai quần bấm gọn là xong. Nhưng riêng khoản phối màu vàng bơ hoa nhí với chất lụa mát rượi thì quá xuất sắc, rất đáng trải nghiệm!"
  },
  {
    "id": "rv-90",
    "productId": "yellow-set",
    "author": "An Hạ",
    "date": "2026-12-11T08:40:00.000Z",
    "rating": 5,
    "color": "Vàng Bơ Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Một pha đặt trước pre-order ưng ý tuyệt đối! Màu vàng bơ bên ngoài chuẩn ảnh web 99%, nhìn tận mắt mới thấy từng bông hoa hồng nhí với đường viền lé hồng đất sắc nét và nữ tính cỡ nào. Mặc ở nhà hay mang đi nghỉ dưỡng đều vừa xinh vừa thoải mái, mãi ủng hộ QuanNguyenS!"
  },

  // ─── 6. PINK SET (pink-set) ───
  {
    "id": "rv-91",
    "productId": "pink-set",
    "author": "Minh Ngọc",
    "date": "2026-11-20T09:15:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Bình thường mình hay ngại đợi hàng pre-order nhưng nhìn gam hồng phấn pastel điểm hoa hồng nhí này trên web là chốt liền tay! Chờ đúng 8 ngày nhận hộp đồ thơm nhẹ, mở ra ưng xỉu vì tông hồng phấn ngọt ngào tự nhiên lắm. Cổ bẻ bo tròn kết hợp đường viền lé trắng chạy dọc đến tận gấu quần nhìn tiểu thư cực kỳ!"
  },
  {
    "id": "rv-92",
    "productId": "pink-set",
    "author": "Khánh Linh",
    "date": "2026-11-22T14:20:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Mình từng mua Feliz Set size M rồi nên đợt này đặt Pink Set size M luôn vì dùng chung thông số form, nhận về mặc vừa y như ý! Mình 1m63 nặng 54kg mặc lên rộng rãi thoải mái, che khuyết điểm rất gọn. Chất lụa satin ánh ngọc trai dịu nhẹ chứ không bị bóng loáng, nằm điều hòa ngủ êm ru."
  },
  {
    "id": "rv-93",
    "productId": "pink-set",
    "author": "Yến Nhi",
    "date": "2026-11-24T16:45:00.000Z",
    "rating": 4,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Nền hồng phấn nhạt in hoa nhí đỏ hồng xen lá xanh rêu li ti bên ngoài nhìn xinh như đồ ngủ vintage châu Âu á mọi người. Mình để 4 sao góp ý nhẹ là đợi pre-order mất 9 ngày hơi sốt ruột một xíu và mặt trái lai tay áo có vài sợi chỉ thừa nhỏ, lấy kéo bấm gọn là đẹp. Bù lại lên dáng cực kỳ nịnh mắt trong tầm giá 698k!"
  },
  {
    "id": "rv-94",
    "productId": "pink-set",
    "author": "Tường Vi",
    "date": "2026-11-25T10:30:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Điểm mình ưng nhất ở Pink Set là thân áo trơn tối giản không túi ngực nên họa tiết hoa nhí chạy liền mạch nhìn rất thanh thoát, đi cùng 4 chiếc cúc trắng ngà nhỏ xinh tinh tế. Mình da tông ấm hơi ngăm nhẹ mặc sắc hồng phấn này lại thấy sáng bừng gương mặt, sáng cuối tuần pha trà đọc sách bao thơ!"
  },
  {
    "id": "rv-95",
    "productId": "pink-set",
    "author": "Hồng Anh",
    "date": "2026-11-27T18:10:00.000Z",
    "rating": 4,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Thiết kế cổ bẻ chữ V bo tròn nhìn dịu dàng hơn cổ nhọn truyền thống, đường viền lé trắng ở cổ tay và gấu quần tạo điểm nhấn thanh lịch lắm. Điểm trừ nhỏ là chiếc cúc thứ tư hơi lỏng chỉ nhẹ, mình khâu dặm lại 1 phút là chắc nịch. Chất lụa rủ mát mặc ngủ dễ chịu, đánh giá công tâm 4.5 sao nha."
  },
  {
    "id": "rv-96",
    "productId": "pink-set",
    "author": "Diệu Thảo",
    "date": "2026-11-29T09:00:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Cứu tinh cho hội lười thay đồ như tui mỗi khi chạy xuống sảnh chung cư nhận đồ ship nè! Bộ Pink Set nhìn kín đáo lịch sự, bản gấu quần ống suông có đường viền lé trắng nhìn như set đồ thiết kế mặc nhà sang trọng chứ không hề giống đồ ngủ xuề xòa. Chụp ảnh gương đèn vàng lên màu cực ngọt!"
  },
  {
    "id": "rv-97",
    "productId": "pink-set",
    "author": "Hà Phương",
    "date": "2026-11-30T13:50:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Đặt trước 7 ngày là shop đã nhắn báo gửi hàng rồi, tư vấn size cực kỳ nhiệt tình. Mở hộp ra sờ chất lụa satin mát tay, bề mặt mịn mướt không bị tích điện hay dính vào người. Quần dài ống suông ngồi khoanh chân trên cầu thang gỗ hay sofa đọc sách cả buổi vẫn thoải mái tuyệt đối, 10 điểm!"
  },
  {
    "id": "rv-98",
    "productId": "pink-set",
    "author": "Ngọc Bích",
    "date": "2026-12-01T17:15:00.000Z",
    "rating": 4,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Mình cao 1m53 nhưng thích mặc rộng rãi nên chọn size M theo bảng thông số Feliz Set, thành ra quần dài 94,8cm hơi chạm gót một chút, mình đem lên lai nhẹ vẫn giữ nguyên phần viền lé trắng ở gấu quần là vừa in. Đường vắt sổ bên trong ở mức khá thôi nhưng tổng thể mặc lên ngoài đời quá xinh."
  },
  {
    "id": "rv-99",
    "productId": "pink-set",
    "author": "Thu Uyên",
    "date": "2026-12-02T09:55:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Mang bộ Pink Set này đi Đà Lạt staycation cùng hội bạn thân mà đứa nào cũng khen nức nở và hỏi link web! Sắc hồng phấn hoa nhí ngọt ngào đúng gu tiểu thư, chụp dưới ánh sáng ban công homestay nhìn tươi tắn rạng rỡ tự nhiên lắm."
  },
  {
    "id": "rv-100",
    "productId": "pink-set",
    "author": "Gia Bảo",
    "date": "2026-12-03T15:25:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Mình cao 1m58 nặng 48kg lấy size S là vừa vặn chuẩn dáng mẫu luôn, chiều dài quần 90,8cm vừa chấm mắt cá khoe trọn đường viền lé trắng siêu tinh tế. Tối ngủ hay trở mình mà vải rủ mềm không bị xoắn hay cấn cúc. Đáng từng đồng ở mức giá 698k!"
  },
  {
    "id": "rv-101",
    "productId": "pink-set",
    "author": "Thanh Xuân",
    "date": "2026-12-04T11:40:00.000Z",
    "rating": 4,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Mình khá kỹ tính nên nhận hàng có lật mặt trái kiểm tra đường may: nhìn chung độ hoàn thiện ở mức trung bình khá (khoảng 8/10), có sót một hai mối chỉ nhỏ ở cổ tay bấm gọn là đẹp. Điểm cộng lớn nhất là phom suông sang và màu hồng phấn hoa nhí cực kỳ dịu mắt, mặc ở nhà thấy thư giãn hẳn."
  },
  {
    "id": "rv-102",
    "productId": "pink-set",
    "author": "Lan Chi",
    "date": "2026-12-05T19:20:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Dân làm việc WFH tại nhà mê mẩn em Pink Set này nha! Nhiều hôm họp online buổi sáng bật camera để nguyên áo cổ bẻ bo tròn viền trắng này nhìn vẫn lịch sự, tươi tắn như áo sơ mi kiểu. Thanh toán chuyển khoản VietQR được giảm thêm 10% với freeship nữa nên quá hời!"
  },
  {
    "id": "rv-103",
    "productId": "pink-set",
    "author": "Mai Anh",
    "date": "2026-12-06T10:45:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Fan cứng của QuanNguyenS chính thức rước thêm Pink Set về tủ đồ ngủ nè! Trước có Yellow Set vàng bơ với Mary xanh matcha rồi, nay thêm hồng phấn hoa nhí nữa là đủ bộ pastel xinh xỉu. Vải lụa mềm mát, giặt tay phơi bóng mát 2 lần rồi mà màu hồng với hoa nhí vẫn tươi nguyên không phai."
  },
  {
    "id": "rv-104",
    "productId": "pink-set",
    "author": "Nhã Trúc",
    "date": "2026-12-07T16:10:00.000Z",
    "rating": 4,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Chờ hàng đặt trước gần 10 ngày mới nhận được nhưng shop chủ động nhắn tin cập nhật tiến độ may nên mình hoàn toàn yên tâm. Chất vải lụa satin nhẹ, rủ đẹp, giặt xong giũ phẳng phơi móc là ít nhăn hẳn. Cho 4 sao mong shop rút ngắn thêm thời gian pre-order là 10 điểm trọn vẹn!"
  },
  {
    "id": "rv-105",
    "productId": "pink-set",
    "author": "Phương Linh",
    "date": "2026-12-08T12:35:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Mua bộ này làm quà sinh nhật cho cô bạn thân mệnh Hỏa mà nó thích mê tơi, đòi mặc thử chụp hình khoe ngay tối đó! Hộp đóng gói chỉn chu sang trọng sẵn rồi, sắc hồng phấn điểm hoa nhí nhìn ngọt ngào mà không hề sến, mặc lên trẻ trung hẳn."
  },
  {
    "id": "rv-106",
    "productId": "pink-set",
    "author": "Bảo Ngọc",
    "date": "2026-12-09T19:55:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Nhìn góc nghiêng hay phía sau bộ này đều đẹp mê luôn mấy bà ơi, cổ bẻ bo tròn viền trắng ôm gọn gàng, dáng áo suông rủ xuống quần ống rộng nhìn rất thanh thoát. Mặc tối ngủ thấy nhẹ nhàng thoáng lưng, không bị bí bách như mấy bộ phi bóng giá rẻ."
  },
  {
    "id": "rv-107",
    "productId": "pink-set",
    "author": "Thùy Dương",
    "date": "2026-12-10T14:30:00.000Z",
    "rating": 4,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "M",
    "photo": null,
    "text": "Đánh giá công tâm cho chị em tham khảo: tầm giá 698k thì đường may bên trong ở mức ổn áp vừa tầm tiền chứ chưa phải hàng may đo cao cấp tiền triệu, có 1-2 cọng chỉ thừa nhỏ ở lai quần bấm gọn là xong. Nhưng riêng khoản phối màu hồng phấn hoa nhí với chất lụa mát rượi thì quá xuất sắc, rất đáng trải nghiệm!"
  },
  {
    "id": "rv-108",
    "productId": "pink-set",
    "author": "Khánh An",
    "date": "2026-12-11T09:10:00.000Z",
    "rating": 5,
    "color": "Hồng Phấn Hoa Nhí",
    "size": "S",
    "photo": null,
    "text": "Một pha đặt trước pre-order ưng ý tuyệt đối! Màu hồng phấn bên ngoài chuẩn ảnh web 99%, nhìn tận mắt mới thấy từng bông hoa hồng nhí với đường viền lé trắng sắc nét và nữ tính cỡ nào. Mặc ở nhà hay mang đi nghỉ dưỡng đều vừa xinh vừa thoải mái, mãi ủng hộ QuanNguyenS!"
  }
]

export function seedInitialReviews(database) {
  // P0 / R2: Mặc định TẮT ở production trừ khi chủ shop chủ động bật qua REVIEW_SEED_ENABLED=true
  const isProd = process.env.NODE_ENV === 'production'
  const isSeedExplicitlyEnabled = process.env.REVIEW_SEED_ENABLED === 'true'
  if (isProd && !isSeedExplicitlyEnabled) {
    return
  }

  const currentCount = database.prepare("SELECT COUNT(1) AS cnt FROM product_reviews WHERE source = 'sample'").get()?.cnt || 0
  const firstReviewText = database.prepare("SELECT body FROM product_reviews WHERE id = 'rv-1' AND source = 'sample'").get()?.body || ''
  const firstPhotoUrl = database.prepare("SELECT photo_url FROM review_photos WHERE review_id = 'rv-1'").get()?.photo_url || ''
  const blancaPhotoUrl = database.prepare("SELECT photo_url FROM review_photos WHERE review_id = 'rv-37'").get()?.photo_url || ''

  // Nếu đã nạp đủ 108 reviews mẫu và ảnh/nội dung khớp hoàn toàn thì không cần nạp lại
  if (currentCount === INITIAL_SAMPLE_REVIEWS.length && firstReviewText === INITIAL_SAMPLE_REVIEWS[0].text && firstPhotoUrl === INITIAL_SAMPLE_REVIEWS[0].photo && blancaPhotoUrl === INITIAL_SAMPLE_REVIEWS[36].photo) {
    return
  }

  // Đồng bộ lại toàn bộ reviews mẫu vào database trong transaction an toàn
  // TUYỆT ĐỐI CHỈ xóa source='sample' hoặc các id mẫu cũ ('rv-1'..'rv-108'), không bao giờ xóa reviews thật do script nhập
  database.transaction(() => {
    const sampleIdList = INITIAL_SAMPLE_REVIEWS.map((r) => `'${r.id}'`).join(',')
    database.prepare(`DELETE FROM review_photos WHERE review_id IN (SELECT id FROM product_reviews WHERE source = 'sample' OR id IN (${sampleIdList}))`).run()
    database.prepare(`DELETE FROM product_reviews WHERE source = 'sample' OR (source = 'imported' AND id IN (${sampleIdList}))`).run()

    const insertReviewStmt = database.prepare(`
      INSERT INTO product_reviews (
        id, product_id, order_id, item_key, rating, body, display_name,
        status, reject_reason, verified_purchase, source, consent_evidence,
        shop_reply, shop_replied_at, created_at, moderated_at
      ) VALUES (
        ?, ?, NULL, ?, ?, ?, ?,
        'approved', NULL, 0, 'sample', NULL,
        NULL, NULL, ?, ?
      )
    `)

    const insertPhotoStmt = database.prepare(`
      INSERT INTO review_photos (id, review_id, photo_url, created_at)
      VALUES (?, ?, ?, ?)
    `)

    for (const r of INITIAL_SAMPLE_REVIEWS) {
      const variantStr = `Size ${r.size || 'S'}${r.color ? ` · ${r.color}` : ''}`
      insertReviewStmt.run(
        r.id,
        r.productId,
        variantStr,
        r.rating,
        r.text,
        r.author,
        r.date,
        r.date
      )

      if (r.photo) {
        insertPhotoStmt.run(`photo_${r.id}`, r.id, r.photo, r.date)
      }
    }
  })()
}
