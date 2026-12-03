"use client";

import { useEffect, useMemo, useState } from "react";
import { Artwork } from "@/components/Artworks";
import { AiAgentDrawer } from "@/components/AiAgentDrawer";
import { finalPrice, money, normalize, products, type Category, type Product } from "@/data/products";

type IconName = 'arrow'|'search'|'heart'|'bag'|'check'|'spark'|'close'|'sliders'|'shield'|'compare'|'clock'|'menu'|'chevron'|'star'|'external';
function Icon({ name, size=20, stroke=1.8 }: { name: IconName; size?: number; stroke?: number }) {
  const common = {width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:stroke,strokeLinecap:'round' as const,strokeLinejoin:'round' as const, 'aria-hidden':true as const};
  const parts: Record<IconName, React.ReactNode> = {
    arrow:<><path d="M4 12h16M13 5l7 7-7 7"/></>,
    search:<><circle cx="10.8" cy="10.8" r="7"/><path d="m16.3 16.3 4.4 4.4"/></>,
    heart:<><path d="M20.6 5.3a5.4 5.4 0 0 0-7.6 0L12 6.4l-1.1-1.1a5.4 5.4 0 0 0-7.6 7.6L12 21l8.6-8.1a5.4 5.4 0 0 0 0-7.6Z"/></>,
    bag:<><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></>,
    check:<><path d="m5 12 4 4L19 6"/></>,
    spark:<><path d="m12 2 2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3L12 2Z"/></>,
    close:<><path d="M5 5 19 19M19 5 5 19"/></>,
    sliders:<><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor" stroke="white"/><circle cx="16" cy="17" r="3" fill="currentColor" stroke="white"/></>,
    shield:<><path d="m12 2 8 4v6c0 5-3 8.5-8 10-5-1.5-8-5-8-10V6l8-4Z"/><path d="m8.7 12 2.1 2.1 4.7-4.7"/></>,
    compare:<><path d="M3 7h18M3 17h18M7 3l-4 4 4 4M17 13l4 4-4 4"/></>,
    clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    menu:<><path d="M4 6h16M4 12h16M4 18h16"/></>,
    chevron:<><path d="m7 10 5 5 5-5"/></>,
    star:<><path d="m12 2.7 2.8 5.7 6.3.9-4.5 4.4 1.1 6.3-5.7-3-5.7 3 1.1-6.3L3 9.3l6.3-.9L12 2.7Z"/></>,
    external:<><path d="M13 5h6v6M19 5l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></>,
  };
  return <svg {...common}>{parts[name]}</svg>;
}

const categories: Array<'Tất cả' | Category> = ['Tất cả','Âm thanh','Sạc & cáp','Thiết bị','Phụ kiện'];

function ProductCard({ product, onCompare, favorite, toggleFavorite }: { product: Product; onCompare: (p: Product)=>void; favorite: boolean; toggleFavorite: (id:string)=>void }) {
  const best = Math.min(...product.offers.map(finalPrice));
  const highest = Math.max(...product.offers.map(finalPrice));
  const percent = highest > 0 ? Math.round((1-best/highest)*100) : 0;
  return <article className="product-card">
    <div className={`product-visual ${product.color}`}>
      <button className={`favorite-btn ${favorite?'active':''}`} aria-label={favorite?'Bỏ yêu thích':'Yêu thích'} aria-pressed={favorite} onClick={()=>toggleFavorite(product.id)}><Icon name="heart" size={17} stroke={2}/></button>
      <div className="art-stage"><Artwork kind={product.artwork}/></div>
      <span className="product-save">CHÊNH LỆCH GIÁ TỚI {percent}%*</span>
    </div>
    <div className="product-meta"><span>{product.category}</span><span>{product.offers.length} nơi bán · Demo</span></div>
    <h3 className="product-title">{product.name}</h3>
    <p className="product-model">{product.model}</p>
    <div className="product-bottom"><div><span className="from-label">Chi phí từ</span><strong className="product-price">{money(best)}</strong></div><button className="product-action" onClick={()=>onCompare(product)}>Soi giá <Icon name="arrow" size={17}/></button></div>
  </article>;
}

function CompareModal({
  product,
  close,
  onAskAi,
}: {
  product: Product;
  close: () => void;
  onAskAi: (prompt: string, productId: string) => void;
}) {
  const [preference,setPreference] = useState<'savings'|'signal'>('savings');
  const sorted = [...product.offers].sort((a,b)=>preference==='savings'?finalPrice(a)-finalPrice(b): b.trust-a.trust || finalPrice(a)-finalPrice(b));
  const preferred = sorted[0];
  const bestPrice = Math.min(...product.offers.map(finalPrice));
  useEffect(()=>{ const callback=(e: KeyboardEvent)=>{if(e.key==='Escape')close();}; document.addEventListener('keydown',callback); document.body.style.overflow='hidden';return()=>{document.removeEventListener('keydown',callback);document.body.style.overflow='';}; },[close]);
  return <div className="overlay" onMouseDown={(e)=>{if(e.target===e.currentTarget)close();}}>
    <section className="compare-modal" role="dialog" aria-modal="true" aria-label={`So sánh giá ${product.name}`}>
      <div className="modal-top"><div><h2>So sánh <em>giá mua</em></h2></div><button className="close-btn" onClick={close} aria-label="Đóng"><Icon name="close" size={21}/></button></div>
      <div className="modal-product"><div className={`modal-art ${product.color}`}><Artwork kind={product.artwork}/></div><div><span className="modal-micro">{product.category} · {product.model}</span><h3>{product.name}</h3><p>{product.description}</p><span className="small-pill">DỮ LIỆU DEMO · HỖ TRỢ AI AGENT</span></div></div>
      <div className="pref-row"><span>Ưu tiên của bạn</span><div className="pref-options"><button className={preference==='savings'?'selected':''} onClick={()=>setPreference('savings')}>Tiết kiệm nhất</button><button className={preference==='signal'?'selected':''} onClick={()=>setPreference('signal')}>Tín hiệu đánh giá cao</button></div></div>
      <div className="comparison-list">
        {sorted.map((offer)=> <div className={`offer-row ${preferred.id===offer.id?'winner':''}`} key={offer.id}>
          <div className="offer-number">{preferred.id===offer.id ? '★' : '•'}</div>
          <div className="offer-main"><strong>{offer.seller}</strong><div className="offer-sub">{offer.platform} <span>·</span> Chỉ số đánh giá mẫu {offer.trust}/5</div><div className="offer-note">{offer.notes}</div></div>
          <div className="offer-right"><strong>{money(finalPrice(offer))}</strong><small>Giá {money(offer.price)} + ship {money(offer.shipping)} - ưu đãi {money(offer.discount)}</small>{preferred.id===offer.id&&<span className="offer-best">PHÙ HỢP ƯU TIÊN ĐANG CHỌN</span>}</div>
        </div>)}
      </div>
      <div className="ai-explanation">
        <div className="ai-head">
          <Icon name="spark" size={18}/>
          <strong>Gợi ý nhanh & AI Copilot</strong>
          <span>Tool-Calling Agent</span>
        </div>
        <p>{preference==='savings'?`Dựa trên giá, phí giao hàng và mã giảm giả định, ${preferred.seller} trên ${preferred.platform} có chi phí thấp nhất: ${money(bestPrice)}. Hãy kiểm tra lại giá và voucher trên sàn trước khi mua.`:`Theo chỉ số đánh giá mô phỏng, ${preferred.seller} có điểm cao nhất (${preferred.trust}/5). Đây không phải xác minh người bán uy tín hoặc hàng chính hãng. Hãy kiểm tra đánh giá và chính sách đổi trả thực tế.`}</p>
        <div className="ai-modal-actions">
          <button
            type="button"
            className="ai-deep-btn"
            onClick={() => {
              close();
              onAskAi(
                `So sánh chi tiết giá và kiểm tra tín hiệu uy tín các gian hàng của ${product.name} theo ưu tiên ${preference === 'savings' ? 'tiết kiệm nhất' : 'đánh giá cao'}.`,
                product.id
              );
            }}
          >
            <Icon name="spark" size={15}/> Hỏi AI Agent phân tích sâu & soi uy tín
          </button>
        </div>
      </div>
      <p className="modal-disclaimer"><Icon name="shield" size={15}/> Dữ liệu và gian hàng trong bản thử nghiệm là ví dụ. AI Agent gọi tool nội bộ và có thể nối trực tiếp Python MCP Bridge.</p>
    </section>
  </div>;
}

export default function Home() {
  const [query,setQuery] = useState('');
  const [appliedQuery,setAppliedQuery] = useState('');
  const [category,setCategory] = useState<'Tất cả'|Category>('Tất cả');
  const [sort,setSort] = useState<'popular'|'price'|'savings'>('popular');
  const [favorites,setFavorites] = useState<string[]>([]);
  const [showFavorites,setShowFavorites] = useState(false);
  const [selected,setSelected] = useState<Product|null>(null);
  const [mobileNav,setMobileNav] = useState(false);
  const [aiOpen,setAiOpen] = useState(false);
  const [aiPrompt,setAiPrompt] = useState<string|undefined>(undefined);
  const [aiProductId,setAiProductId] = useState<string|undefined>(undefined);

  const visible = useMemo(()=>{
    let result = products.filter(p => (category==='Tất cả'||p.category===category)
     && (!showFavorites || favorites.includes(p.id))
     && (!appliedQuery||normalize(`${p.name} ${p.model} ${p.category} ${p.description}`).includes(normalize(appliedQuery))));
    if(sort==='price') result = [...result].sort((a,b)=>Math.min(...a.offers.map(finalPrice))-Math.min(...b.offers.map(finalPrice)));
    if(sort==='savings') result = [...result].sort((a,b)=>{const savings=(p:Product)=>{const nums=p.offers.map(finalPrice);return 1-Math.min(...nums)/Math.max(...nums);};return savings(b)-savings(a);});
    return result;
  },[category,appliedQuery,sort,favorites,showFavorites]);

  const goProducts=()=>{document.getElementById('san-pham')?.scrollIntoView({behavior:'smooth',block:'start'});};
  const onSearch=(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();setCategory('Tất cả');setShowFavorites(false);setAppliedQuery(query.trim());setTimeout(goProducts,10);};
  const toggleFav=(id:string)=>setFavorites(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id]);
  const openAiWithPrompt=(prompt:string, productId?:string)=>{setAiProductId(productId);setAiPrompt(prompt);setAiOpen(true);};

  return <>
    <header className="site-header"><div className="container header-content">
      <a className="wordmark" href="#trang-chu" aria-label="DealLen, trang chủ">Deal<span>Len</span></a>
      <nav className={mobileNav?'nav-links open':'nav-links'} aria-label="Điều hướng"><a href="#san-pham" onClick={()=>setMobileNav(false)}>Deal đang lên</a><a href="#cach-hoat-dong" onClick={()=>setMobileNav(false)}>Cách DealLen hoạt động</a><a href="#ve-deallen" onClick={()=>setMobileNav(false)}>Về tụi mình</a></nav>
      <div className="header-actions">
        <button className={`header-heart ${showFavorites?'on':''}`} onClick={()=>{setShowFavorites(v=>!v);setCategory('Tất cả');setAppliedQuery('');setQuery('');goProducts();}} title="Xem sản phẩm yêu thích" aria-label="Xem sản phẩm yêu thích"><Icon name="heart" size={20}/>{favorites.length>0&&<small>{favorites.length}</small>}</button>
        <button className="header-ai-btn" onClick={()=>{setAiProductId(undefined);setAiOpen(true);}}><Icon name="spark" size={15}/> AI Copilot</button>
        <button className="header-cta" onClick={goProducts}>Soi deal ngay <Icon name="arrow" size={16}/></button>
        <button className="menu-btn" aria-label="Mở menu" onClick={()=>setMobileNav(v=>!v)}><Icon name={mobileNav?'close':'menu'} /></button>
      </div>
    </div></header>

    <main>
      <section className="hero" id="trang-chu"><div className="container hero-layout">
        <div className="hero-copy">
          <h1>Mua đồ<br/><span>đừng <em>hớ!</em></span><br/>Deal xịn<br/><span>thì <em>lên.</em></span></h1>
          <p>Một món đồ, nhiều nơi bán, muôn kiểu giá. Để <strong>DealLen</strong> soi giúp bạn, so sánh nhanh hơn, chọn mua tỉnh hơn.</p>
          <form className="hero-search" onSubmit={onSearch}><Icon name="search" size={22}/><input aria-label="Tên sản phẩm cần tìm" placeholder="Bạn đang muốn săn món gì?" value={query} onChange={e=>setQuery(e.target.value)}/><button aria-label="Tìm sản phẩm" type="submit"><Icon name="arrow" size={24}/></button></form>
          <div className="hot-keywords">
            <span>HỎI AI NHANH:</span>
            <button type="button" onClick={()=>openAiWithPrompt('Tìm tai nghe dưới 350k tốt nhất')}><span>✦</span> Tai nghe &lt; 350k</button>
            <button type="button" onClick={()=>openAiWithPrompt('Tính combo củ sạc Volt Mini 20W và cáp Flex C-C 100W rẻ nhất')}><span>✦</span> Combo sạc + cáp</button>
            <button type="button" onClick={()=>openAiWithPrompt('Kiểm tra uy tín gian hàng Loop Mouse M1')}><span>✦</span> Soi uy tín shop</button>
          </div>
        </div>
        <div className="hero-scene" aria-label="Minh họa tai nghe">
          <div className="scene-ring"></div><div className="scene-product"><Artwork kind="headphones" hero/></div>
        </div>
      </div></section>

      <section className="product-section container" id="san-pham">
        <div className="section-head"><div><h2>Deal đáng <em>soi</em></h2><p>Chọn một sản phẩm để xem so sánh giá hoặc bấm AI Copilot để Agent gọi tool phân tích.</p></div></div>
        <div className="filter-toolbar"><div className="category-tabs">{categories.map(c=><button key={c} onClick={()=>{setCategory(c);setShowFavorites(false);}} className={category===c&&!showFavorites?'active':''}>{c}</button>)}</div><label className="sort-select"><Icon name="sliders" size={17}/><select value={sort} onChange={e=>setSort(e.target.value as 'popular'|'price'|'savings')} aria-label="Sắp xếp sản phẩm"><option value="popular">Nổi bật</option><option value="price">Giá thấp trước</option><option value="savings">Chênh lệch giá lớn</option></select><Icon name="chevron" size={16}/></label></div>
        {(appliedQuery||showFavorites)&&<div className="search-feedback"><span>{showFavorites?`Món yêu thích (${favorites.length})`:`Kết quả cho: “${appliedQuery}”`}</span><button onClick={()=>{setAppliedQuery('');setQuery('');setShowFavorites(false);}}>Xóa lọc ×</button></div>}
        <div className="product-grid">{visible.length?visible.map(p=><ProductCard key={p.id} product={p} onCompare={setSelected} favorite={favorites.includes(p.id)} toggleFavorite={toggleFav}/>):<div className="empty-state"><div>:(</div><h3>Chưa thấy deal nào khớp.</h3><p>Thử “tai nghe”, “cáp”, “sạc” hoặc hỏi trực tiếp AI Copilot nhé.</p><button onClick={()=>{setCategory('Tất cả');setShowFavorites(false);setAppliedQuery('');setQuery('');}}>Xem toàn bộ deal <Icon name="arrow" size={16}/></button></div>}</div>
      </section>

      <section className="why-section" id="cach-hoat-dong"><div className="container why-grid"><div className="why-intro"><h2>Không chỉ<br/>rẻ. Phải <i>đáng.</i></h2><p>DealLen kết hợp AI Agent gọi tool minh bạch giúp bạn kiểm tra thông tin trước khi quyết định mua.</p></div><div className="why-list">
        <div className="why-row"><span>01 /</span><div><h3>Tìm đúng món</h3><p>AI Smart Search hỗ trợ tiếng Việt tự nhiên, đối chiếu đúng biến thể và thông số để tránh so nhầm hai sản phẩm khác nhau.</p></div></div>
        <div className="why-row"><span>02 /</span><div><h3>Soi kỹ từng giá</h3><p>Tool tính tổng chi phí thực: giá niêm yết + phí ship - ưu đãi. Không bịa giá, không giấu điều kiện.</p></div></div>
        <div className="why-row"><span>03 /</span><div><h3>Nhìn cả người bán</h3><p>Tool phân tích tín hiệu uy tín công khai; cảnh báo gian hàng trùng tên chưa xác minh cùng chủ sở hữu.</p></div></div>
        <div className="why-row"><span>04 /</span><div><h3>Chốt deal có lý do</h3><p>Đưa ra gợi ý theo ưu tiên của bạn kèm log gọi tool minh bạch, sẵn sàng mở rộng kết nối MCP tới các sàn và ví MoMo.</p></div></div>
      </div></div></section>

      <section className="about-section container" id="ve-deallen"><h2>Mua thông minh<br/>cũng là một kiểu <em>yêu mình.</em></h2><p>DealLen bắt đầu từ một câu hỏi rất bình thường: “Ủa, sao cùng món này mà chỗ kia bán rẻ hơn?” Tụi mình muốn biến sự tò mò đó thành một thói quen mua sắm dễ chịu hơn.</p><button onClick={()=>{setAiProductId(undefined);setAiOpen(true);}}>Trò chuyện với DealLen AI <Icon name="spark" size={18}/></button></section>
    </main>
    <footer className="footer"><div className="container footer-main"><div><a className="footer-brand" href="#trang-chu">DealLen</a><p>So sánh trước khi chọn mua.</p></div><div className="footer-links"><a href="#san-pham">Soi deal</a><a href="#cach-hoat-dong">Cách hoạt động</a><a href="#ve-deallen">Về DealLen</a></div></div></footer>

    <button className="agent-fab" onClick={()=>{setAiProductId(undefined);setAiOpen(true);}} aria-label="Mở DealLen AI Copilot">
      <Icon name="spark" size={18}/>
      <span>Hỏi AI DealLen</span>
    </button>

    {selected&&<CompareModal key={selected.id} product={selected} close={()=>setSelected(null)} onAskAi={openAiWithPrompt} />}

    <AiAgentDrawer
      open={aiOpen}
      onClose={()=>setAiOpen(false)}
      initialPrompt={aiPrompt}
      productContextId={aiProductId}
      onConsumeInitialPrompt={()=>setAiPrompt(undefined)}
    />
  </>;
}
