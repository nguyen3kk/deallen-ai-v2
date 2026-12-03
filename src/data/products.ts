export type Category = 'Âm thanh' | 'Sạc & cáp' | 'Thiết bị' | 'Phụ kiện';
export type ArtworkKind = 'buds' | 'charger' | 'mouse' | 'cable' | 'keyboard' | 'headphones';
export type PlatformName = 'Shopee' | 'TikTok Shop';

export interface Offer {
  id: string;
  platform: PlatformName;
  seller: string;
  price: number;
  shipping: number;
  discount: number;
  trust: number;
  notes: string;
  observedAt?: string;
  warrantyMonths?: number;
  returnDays?: number;
  officialBadgeDemo?: boolean;
  voucherCondition?: string;
}

export interface ProductSpecs {
  connectivity: string;
  powerW?: number;
  lengthM?: number;
  batteryHours?: number;
  weightG?: number;
  layoutKeys?: number;
  noiseCancelling?: boolean;
  warrantyMonths: number;
  color: string;
  highlights: string[];
  unavailableVariants: string[];
}

export interface PriceObservation {
  date: string;
  lowestFinalPriceVnd: number;
  avgListedPriceVnd: number;
  note: string;
}

export interface ReviewSignalSummary {
  totalSampleReviews: number;
  verifiedPurchaseRatio: number;
  mediaReviewRatio: number;
  pros: string[];
  cons: string[];
  seedingSignals: string[];
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  model: string;
  category: Category;
  artwork: ArtworkKind;
  color: string;
  label: string;
  description: string;
  specs: ProductSpecs;
  priceHistory: PriceObservation[];
  reviewSignals: ReviewSignalSummary;
  offers: Offer[];
}

export interface DemoVoucher {
  code: string;
  platform: 'Tất cả' | PlatformName;
  paymentMethod: 'all' | 'momo_wallet' | 'momo_paylater';
  type: 'fixed' | 'percent' | 'shipping';
  value: number;
  maxDiscountVnd?: number;
  minSpendVnd: number;
  condition: string;
}

export const demoVouchers: DemoVoucher[] = [
  {
    code: 'FREESHIP20K',
    platform: 'Tất cả',
    paymentMethod: 'all',
    type: 'shipping',
    value: 20000,
    minSpendVnd: 150000,
    condition: 'Hỗ trợ phí ship tối đa 20.000đ cho đơn từ 150.000đ (mẫu demo).',
  },
  {
    code: 'MOMO15K',
    platform: 'Tất cả',
    paymentMethod: 'momo_wallet',
    type: 'fixed',
    value: 15000,
    minSpendVnd: 200000,
    condition: 'Giảm 15.000đ khi thanh toán qua Ví MoMo cho đơn từ 200.000đ (mẫu demo).',
  },
  {
    code: 'MOMOPAYLATER50K',
    platform: 'Tất cả',
    paymentMethod: 'momo_paylater',
    type: 'percent',
    value: 8,
    maxDiscountVnd: 50000,
    minSpendVnd: 500000,
    condition: 'Giảm 8% tối đa 50.000đ qua Ví Trả Sau MoMo cho đơn từ 500.000đ (mẫu demo).',
  },
  {
    code: 'SHOPEE30K',
    platform: 'Shopee',
    paymentMethod: 'all',
    type: 'fixed',
    value: 30000,
    minSpendVnd: 400000,
    condition: 'Mã sàn Shopee mẫu giảm 30.000đ cho đơn hàng công nghệ từ 400.000đ.',
  },
  {
    code: 'TIKTOK25K',
    platform: 'TikTok Shop',
    paymentMethod: 'all',
    type: 'fixed',
    value: 25000,
    minSpendVnd: 290000,
    condition: 'Voucher TikTok Shop mẫu giảm 25.000đ cho đơn từ 290.000đ.',
  },
];

export const products: Product[] = [
  {
    id: 'buds-s2',
    name: 'Halo Buds S2',
    brand: 'Halo Audio',
    model: 'Tai nghe Bluetooth / bản S2',
    category: 'Âm thanh',
    artwork: 'buds',
    color: 'peach',
    label: 'SOI GIÁ HOT',
    description: 'Tai nghe không dây nhỏ gọn, hộp sạc mini và thiết kế trẻ trung.',
    specs: {
      connectivity: 'Bluetooth 5.3 / USB-C',
      batteryHours: 24,
      weightG: 38,
      noiseCancelling: false,
      warrantyMonths: 12,
      color: 'Hồng đào pastel',
      highlights: ['Bluetooth 5.3 ổn định', 'Pin hộp sạc 24 giờ', 'Độ trễ thấp cho xem video'],
      unavailableVariants: ['Không có chống ồn chủ động ANC', 'Không có bản Halo Buds S2 Pro'],
    },
    priceHistory: [
      { date: '2026-10-15', lowestFinalPriceVnd: 319000, avgListedPriceVnd: 339000, note: 'Mức giá nền đầu kỳ (demo)' },
      { date: '2026-11-11', lowestFinalPriceVnd: 285000, avgListedPriceVnd: 325000, note: 'Đợt sale 11/11 mẫu' },
      { date: '2026-12-03', lowestFinalPriceVnd: 291000, avgListedPriceVnd: 314333, note: 'Quan sát hiện tại (demo)' },
    ],
    reviewSignals: {
      totalSampleReviews: 420,
      verifiedPurchaseRatio: 0.88,
      mediaReviewRatio: 0.34,
      pros: ['Thiết kế nhỏ gọn dễ bỏ túi', 'Kết nối nhanh với điện thoại', 'Pin hộp sạc đủ dùng 3-4 ngày'],
      cons: ['Không có chống ồn chủ động ANC khi đi xe buýt', 'Micro thu âm ngoài trời mức khá'],
      seedingSignals: ['Tỉ lệ đánh giá kèm ảnh thực tế 34%, chưa thấy cụm review lặp nội dung bất thường trong dữ liệu mẫu.'],
    },
    offers: [
      { id:'o1', platform:'Shopee', seller:'Âm Thanh Bốn Mùa', price:329000, shipping:22000, discount:60000, trust:4.7, notes:'Mã giảm demo 60.000đ', observedAt:'2026-12-03T09:00:00+07:00', warrantyMonths:12, returnDays:15, voucherCondition:'Áp dụng mã demo tối đa 60.000đ' },
      { id:'o2', platform:'TikTok Shop', seller:'Âm Thanh Bốn Mùa', price:299000, shipping:25000, discount:15000, trust:4.5, notes:'Ưu đãi demo 15.000đ', observedAt:'2026-12-03T09:05:00+07:00', warrantyMonths:12, returnDays:7, voucherCondition:'Ưu đãi livestream mẫu 15.000đ' },
      { id:'o3', platform:'Shopee', seller:'Góc Công Nghệ', price:315000, shipping:30000, discount:18000, trust:4.8, notes:'Gian hàng demo', observedAt:'2026-12-03T09:10:00+07:00', warrantyMonths:12, returnDays:15 },
    ],
  },
  {
    id: 'volt20',
    name: 'Volt Mini 20W',
    brand: 'Volty',
    model: 'Củ sạc USB-C / 20W',
    category: 'Sạc & cáp',
    artwork: 'charger',
    color: 'lemon',
    label: 'GIÁ XINH',
    description: 'Sạc gọn cho điện thoại, một cổng USB-C và công suất 20W.',
    specs: {
      connectivity: '1 cổng USB-C PD 3.0',
      powerW: 20,
      weightG: 46,
      warrantyMonths: 18,
      color: 'Vàng kem',
      highlights: ['Chuẩn sạc nhanh PD 20W', 'Chân gập nhỏ gọn', 'Chống quá nhiệt cơ bản'],
      unavailableVariants: ['Chỉ có công suất 20W (không có bản 30W, 45W hay 65W)', 'Không có cổng USB-A'],
    },
    priceHistory: [
      { date: '2026-10-15', lowestFinalPriceVnd: 235000, avgListedPriceVnd: 249000, note: 'Giá mẫu tháng 10' },
      { date: '2026-11-11', lowestFinalPriceVnd: 215000, avgListedPriceVnd: 239000, note: 'Đợt giảm giá giữa tháng 11' },
      { date: '2026-12-03', lowestFinalPriceVnd: 227000, avgListedPriceVnd: 235667, note: 'Quan sát hiện tại (demo)' },
    ],
    reviewSignals: {
      totalSampleReviews: 685,
      verifiedPurchaseRatio: 0.92,
      mediaReviewRatio: 0.41,
      pros: ['Sạc nhanh ổn định cho iPhone/Android 20W', 'Ít nóng khi sạc qua đêm', 'Kích thước nhỏ không vướng ổ cắm'],
      cons: ['Chỉ 1 cổng USB-C, không sạc được laptop', 'Không kèm sẵn dây cáp trong hộp'],
      seedingSignals: ['Gian hàng Volty Official Demo có mật độ đánh giá đều theo thời gian, tỷ lệ ảnh thực tế cao (41%).'],
    },
    offers: [
      {id:'o4', platform:'Shopee', seller:'Volty Official Demo', price:249000, shipping:18000, discount:40000, trust:4.9, notes:'Đã trừ voucher demo', observedAt:'2026-12-03T09:00:00+07:00', warrantyMonths:18, returnDays:15, officialBadgeDemo:true},
      {id:'o5', platform:'TikTok Shop', seller:'Điện tử Gogo', price:219000, shipping:30000, discount:10000, trust:4.5, notes:'Khác người bán', observedAt:'2026-12-03T09:05:00+07:00', warrantyMonths:12, returnDays:7},
      {id:'o6', platform:'Shopee', seller:'Tiệm Phụ Kiện Xinh', price:239000, shipping:16000, discount:15000, trust:4.6, notes:'Giá demo', observedAt:'2026-12-03T09:10:00+07:00', warrantyMonths:12, returnDays:15},
    ],
  },
  {
    id: 'loop-m1',
    name: 'Loop Mouse M1',
    brand: 'Loop Gear',
    model: 'Chuột không dây / màu hồng',
    category: 'Thiết bị',
    artwork: 'mouse',
    color: 'lavender',
    label: 'NEW DROP',
    description: 'Chuột không dây dáng dẹt, tiếng click êm và dễ mang theo.',
    specs: {
      connectivity: 'Dual-mode Bluetooth 5.1 + USB Receiver 2.4GHz',
      weightG: 68,
      warrantyMonths: 12,
      color: 'Hồng tím pastel',
      highlights: ['Switch silent giảm tiếng click', 'Pin sạc cổng USB-C', '3 mức DPI 800/1200/1600'],
      unavailableVariants: ['Không có bản chuột gaming DPI cao', 'Không có bản công thái học dọc'],
    },
    priceHistory: [
      { date: '2026-10-15', lowestFinalPriceVnd: 449000, avgListedPriceVnd: 465000, note: 'Mới lên kệ mẫu' },
      { date: '2026-11-11', lowestFinalPriceVnd: 425000, avgListedPriceVnd: 449000, note: 'Đợt sale 11/11 mẫu' },
      { date: '2026-12-03', lowestFinalPriceVnd: 431000, avgListedPriceVnd: 444333, note: 'Quan sát hiện tại (demo)' },
    ],
    reviewSignals: {
      totalSampleReviews: 215,
      verifiedPurchaseRatio: 0.86,
      mediaReviewRatio: 0.29,
      pros: ['Nút bấm êm phù hợp thư viện và văn phòng', 'Màu pastel đẹp đúng ảnh', 'Chuyển nhanh giữa laptop và tablet'],
      cons: ['Dáng dẹt nên người tay lớn cầm lâu hơi mỏi', 'DPI tối đa 1600 không chuyên cho game FPS'],
      seedingSignals: ['Lưu ý: có 2 gian hàng cùng tên Desk Club trên Shopee và TikTok Shop nhưng chưa có bằng chứng xác minh cùng chủ sở hữu.'],
    },
    offers: [
      {id:'o7', platform:'Shopee', seller:'Desk Club', price:459000, shipping:22000, discount:50000, trust:4.7, notes:'Giá demo', observedAt:'2026-12-03T09:00:00+07:00', warrantyMonths:12, returnDays:15},
      {id:'o8', platform:'TikTok Shop', seller:'Desk Club', price:445000, shipping:25000, discount:10000, trust:4.6, notes:'Chưa xác minh cùng chủ', observedAt:'2026-12-03T09:05:00+07:00', warrantyMonths:6, returnDays:7},
      {id:'o9', platform:'Shopee', seller:'WorkSpace Corner', price:429000, shipping:28000, discount:18000, trust:4.8, notes:'Giá demo', observedAt:'2026-12-03T09:10:00+07:00', warrantyMonths:12, returnDays:15},
    ],
  },
  {
    id: 'flex100',
    name: 'Flex C-C 100W',
    brand: 'FlexTech',
    model: 'Cáp USB-C / dài 1 mét',
    category: 'Sạc & cáp',
    artwork: 'cable',
    color: 'mint',
    label: 'NHỎ MÀ CHẤT',
    description: 'Cáp bọc dù hỗ trợ sạc USB-C, phiên bản dài đúng 1 mét.',
    specs: {
      connectivity: 'USB-C sang USB-C (chip E-Marker)',
      powerW: 100,
      lengthM: 1,
      weightG: 32,
      warrantyMonths: 12,
      color: 'Xanh bạc hà',
      highlights: ['Hỗ trợ Power Delivery tới 100W', 'Dây bọc dù chống rối', 'Dài đúng 1 mét'],
      unavailableVariants: ['Chỉ có chiều dài 1 mét (không có bản 1.5m, 2m hay 3m)', 'Không hỗ trợ đầu Lightning'],
    },
    priceHistory: [
      { date: '2026-10-15', lowestFinalPriceVnd: 118000, avgListedPriceVnd: 120000, note: 'Giá niêm yết ổn định (demo)' },
      { date: '2026-11-11', lowestFinalPriceVnd: 109000, avgListedPriceVnd: 115000, note: 'Khuyến mãi mẫu 11/11' },
      { date: '2026-12-03', lowestFinalPriceVnd: 111000, avgListedPriceVnd: 111333, note: 'Quan sát hiện tại (demo)' },
    ],
    reviewSignals: {
      totalSampleReviews: 530,
      verifiedPurchaseRatio: 0.91,
      mediaReviewRatio: 0.25,
      pros: ['Sạc được laptop và tablet 65W-100W', 'Đầu cáp chắc chắn, dây bọc dù bền'],
      cons: ['Chiều dài 1m hơi ngắn nếu ổ điện ở xa bàn làm việc', 'Truyền dữ liệu chuẩn USB 2.0 (480Mbps), không xuất hình 4K'],
      seedingSignals: ['Gian hàng TikTok Shop có điểm mẫu 4.3/5 (thấp hơn ngưỡng 4.5/5), có phản hồi giao hàng chậm vào giờ cao điểm.'],
    },
    offers: [
      {id:'o10', platform:'Shopee', seller:'Dây Cáp Nhà Mình', price:119000, shipping:22000, discount:30000, trust:4.5, notes:'Giá demo', observedAt:'2026-12-03T09:00:00+07:00', warrantyMonths:12, returnDays:15},
      {id:'o11', platform:'TikTok Shop', seller:'Dây Cáp Nhà Mình', price:105000, shipping:18000, discount:5000, trust:4.3, notes:'Giá demo', observedAt:'2026-12-03T09:05:00+07:00', warrantyMonths:6, returnDays:7},
      {id:'o12', platform:'Shopee', seller:'Sạc Ngon', price:110000, shipping:26000, discount:10000, trust:4.8, notes:'Giá demo', observedAt:'2026-12-03T09:10:00+07:00', warrantyMonths:12, returnDays:15},
    ],
  },
  {
    id: 'pebble68',
    name: 'Pebble Keys 68',
    brand: 'Pebble Studio',
    model: 'Bàn phím cơ / 68 phím',
    category: 'Thiết bị',
    artwork: 'keyboard',
    color: 'ice',
    label: 'DEAL CÓ GU',
    description: 'Bàn phím layout nhỏ gọn với phối màu pastel và kết nối USB-C.',
    specs: {
      connectivity: 'USB-C có dây tháo rời + Bluetooth 5.0',
      layoutKeys: 68,
      batteryHours: 40,
      weightG: 640,
      warrantyMonths: 12,
      color: 'Xanh băng pastel',
      highlights: ['Layout 68 phím tiết kiệm diện tích', 'Hot-swap 5-pin', 'Keycap PBT phối màu pastel'],
      unavailableVariants: ['Chỉ có layout 68 phím (không có bản TKL 87 phím hay Fullsize 104 phím)', 'Không có phím số Numpad'],
    },
    priceHistory: [
      { date: '2026-10-15', lowestFinalPriceVnd: 890000, avgListedPriceVnd: 899000, note: 'Mức giá đầu kỳ (demo)' },
      { date: '2026-11-11', lowestFinalPriceVnd: 829000, avgListedPriceVnd: 870000, note: 'Sale lớn 11/11 mẫu' },
      { date: '2026-12-03', lowestFinalPriceVnd: 839000, avgListedPriceVnd: 858000, note: 'Quan sát hiện tại (demo)' },
    ],
    reviewSignals: {
      totalSampleReviews: 310,
      verifiedPurchaseRatio: 0.9,
      mediaReviewRatio: 0.46,
      pros: ['Gõ êm, build chắc chắn trong tầm giá dưới 900k', 'Phối màu đẹp, gọn bàn làm việc'],
      cons: ['Thiếu hàng phím F1-F12 riêng và Numpad', 'Không hỗ trợ LED RGB per-key (chỉ LED trắng)'],
      seedingSignals: ['Tỉ lệ đánh giá có video test âm thanh gõ phím cao (46%), tín hiệu đánh giá tự nhiên.'],
    },
    offers: [
      {id:'o13', platform:'Shopee', seller:'Bàn Phím Vui', price:879000, shipping:35000, discount:75000, trust:4.8, notes:'Giá demo', observedAt:'2026-12-03T09:00:00+07:00', warrantyMonths:12, returnDays:15},
      {id:'o14', platform:'TikTok Shop', seller:'Bàn Phím Vui', price:850000, shipping:29000, discount:20000, trust:4.6, notes:'Giá demo', observedAt:'2026-12-03T09:05:00+07:00', warrantyMonths:12, returnDays:7},
      {id:'o15', platform:'Shopee', seller:'Keyboard Studio', price:845000, shipping:34000, discount:15000, trust:4.9, notes:'Giá demo', observedAt:'2026-12-03T09:10:00+07:00', warrantyMonths:12, returnDays:15, officialBadgeDemo:true},
    ],
  },
  {
    id: 'auro-x',
    name: 'Auro X Studio',
    brand: 'Auro Acoustic',
    model: 'Tai nghe chụp tai / chống ồn',
    category: 'Âm thanh',
    artwork: 'headphones',
    color: 'rose',
    label: 'ĐÁNG NGÓ',
    description: 'Tai nghe over-ear êm tai với đệm mềm và phong cách tối giản.',
    specs: {
      connectivity: 'Bluetooth 5.3 + Jack 3.5mm + USB-C sạc nhanh',
      batteryHours: 45,
      weightG: 245,
      noiseCancelling: true,
      warrantyMonths: 18,
      color: 'Hồng phấn tối giản',
      highlights: ['Chống ồn chủ động ANC', 'Pin tới 45 giờ', 'Đệm tai memory foam êm ái'],
      unavailableVariants: ['Không hỗ trợ chống nước IPX', 'Không phải tai nghe nhét tai (in-ear)'],
    },
    priceHistory: [
      { date: '2026-10-15', lowestFinalPriceVnd: 1260000, avgListedPriceVnd: 1295000, note: 'Giá mẫu tháng 10' },
      { date: '2026-11-11', lowestFinalPriceVnd: 1175000, avgListedPriceVnd: 1260000, note: 'Đợt giảm giá 11/11 mẫu' },
      { date: '2026-12-03', lowestFinalPriceVnd: 1195000, avgListedPriceVnd: 1253333, note: 'Quan sát hiện tại (demo)' },
    ],
    reviewSignals: {
      totalSampleReviews: 290,
      verifiedPurchaseRatio: 0.89,
      mediaReviewRatio: 0.38,
      pros: ['Đeo lâu ít đau tai nhờ đệm mềm', 'Chống ồn ANC hiệu quả ở quán cà phê', 'Pin trâu 45 giờ'],
      cons: ['Hơi nóng tai khi đeo ngoài trời trưa hè', 'Hộp đựng vải chưa chống sốc cứng'],
      seedingSignals: ['Shop Music Every Day trên TikTok Shop có trust 4.4/5 — cần xem kỹ chính sách đổi trả 7 ngày và tem bảo hành.'],
    },
    offers: [
      {id:'o16', platform:'Shopee', seller:'Sound District', price:1290000, shipping:35000, discount:130000, trust:4.9, notes:'Giá demo', observedAt:'2026-12-03T09:00:00+07:00', warrantyMonths:18, returnDays:15, officialBadgeDemo:true},
      {id:'o17', platform:'TikTok Shop', seller:'Music Every Day', price:1250000, shipping:30000, discount:65000, trust:4.4, notes:'Giá demo', observedAt:'2026-12-03T09:05:00+07:00', warrantyMonths:12, returnDays:7},
      {id:'o18', platform:'Shopee', seller:'Audio Mood', price:1220000, shipping:25000, discount:45000, trust:4.7, notes:'Giá demo', observedAt:'2026-12-03T09:10:00+07:00', warrantyMonths:12, returnDays:15},
    ],
  },
];

export const finalPrice = (offer: Offer) => offer.price + offer.shipping - offer.discount;
export const money = (value: number) => new Intl.NumberFormat('vi-VN', {style:'currency', currency:'VND', maximumFractionDigits:0}).format(value);
export const normalize = (input: string) => input.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g,'d');
