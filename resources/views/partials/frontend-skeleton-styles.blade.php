{{-- Styles for the page-shaped loading skeleton (frontend-skeleton.blade.php before the app starts, PageSkeleton.jsx after). --}}
<style id="frontend-skeleton-styles">
    .fsk,.fsk-header{--fsk-base:#eef1f5;--fsk-shine:#f7f9fb}
    .fsk{min-height:70vh;padding-bottom:48px;font-size:0}
    .fsk *,.fsk-header *{box-sizing:border-box}
    .fsk-b{border-radius:10px;background:linear-gradient(90deg,var(--fsk-base) 25%,var(--fsk-shine) 37%,var(--fsk-base) 63%);background-size:400% 100%;animation:fsk-shine 1.4s ease infinite}
    @keyframes fsk-shine{0%{background-position:100% 50%}100%{background-position:0 50%}}
    @media (prefers-reduced-motion:reduce){.fsk-b{animation:none;background:var(--fsk-base)}}
    .fsk-header{border-bottom:1px solid #f1f4f8;background:#fff}
    .fsk-header__inner{display:flex;align-items:center;justify-content:space-between;gap:24px;max-width:1320px;height:72px;margin:0 auto;padding:0 12px}
    .fsk-header__logo{flex:0 0 140px;height:30px}
    .fsk-header__menu{display:flex;flex:1;justify-content:center;gap:28px;min-width:0;overflow:hidden}
    .fsk-header__link{flex:0 0 64px;height:12px;border-radius:6px}
    .fsk-header__tool{flex:0 0 110px;height:36px;border-radius:999px}
    @media (max-width:991px){.fsk-header__menu{display:none}.fsk-header__tool{flex-basis:40px}}
    .fsk-wrap{max-width:1320px;margin:0 auto;padding:0 12px}
    .fsk-top{padding-top:28px}
    .fsk-line{height:14px;margin:0 0 12px}
    .fsk-line.big{height:26px;margin-bottom:14px}
    .fsk-line.tall{height:22px}
    .fsk-line.center{margin-left:auto;margin-right:auto}
    .fsk .w15{width:15%}.fsk .w20{width:20%}.fsk .w30{width:30%}.fsk .w40{width:40%}.fsk .w50{width:50%}.fsk .w60{width:60%}.fsk .w70{width:70%}.fsk .w80{width:80%}.fsk .w90{width:90%}.fsk .w100{width:100%}
    .fsk-hero{height:460px;border-radius:0}
    .fsk-banner{display:flex;flex-direction:column;justify-content:center;height:260px;padding:0 12px;background:var(--fsk-base)}
    .fsk-banner .fsk-b{--fsk-base:#e3e8ef;--fsk-shine:#edf1f6}
    .fsk-search{position:relative;margin:-48px auto 32px;padding:18px;border:1px solid #e8edf3;border-radius:16px;background:#fff;box-shadow:0 10px 30px rgba(15,23,42,.06)}
    .fsk--home .fsk-search{margin-top:-90px}
    .fsk-tabs{display:flex;gap:10px;margin-bottom:14px}
    .fsk-tab{width:96px;height:40px}
    .fsk-fields{display:flex;gap:12px}
    .fsk-field{flex:1 1 0;height:56px;margin-bottom:0}
    .fsk-auth .fsk-field{flex:none;margin-bottom:14px}
    .fsk-btn{flex:0 0 140px;height:56px}
    .fsk-btn.wide{width:100%;height:44px;margin:6px 0 16px}
    .fsk-title{width:280px;height:30px;margin:48px auto 24px}
    .fsk-grid{display:grid;gap:24px}
    .fsk-grid--3{grid-template-columns:repeat(3,minmax(0,1fr))}
    .fsk-grid--4{grid-template-columns:repeat(4,minmax(0,1fr))}
    .fsk-card{overflow:hidden;border:1px solid #edf0f4;border-radius:16px;background:#fff}
    .fsk-card__img{height:200px;border-radius:0}
    .fsk-card__body{padding:16px}
    .fsk-cols{display:grid;gap:24px;align-items:start}
    .fsk-cols--left{grid-template-columns:305px minmax(0,1fr)}
    .fsk-cols--right{grid-template-columns:minmax(0,1fr) 416px;margin-top:28px}
    .fsk-side{padding:18px;border:1px solid #edf0f4;border-radius:16px;background:#fff}
    .fsk-side__group+.fsk-side__group{margin-top:22px;padding-top:18px;border-top:1px solid #f1f4f8}
    .fsk-gallery{display:grid;grid-template-columns:2fr 1fr;grid-template-rows:200px 200px;gap:12px;margin-top:20px}
    .fsk-gallery .fsk-b:first-child{grid-row:span 2}
    .fsk-para{margin-bottom:28px}
    .fsk-banner.tall{height:440px;margin:16px 16px 0;border-radius:20px}
    .fsk-banner.tall .fsk-line.big{height:40px}
    .fsk-article{display:grid;grid-template-columns:240px minmax(0,720px);justify-content:center;align-items:start;gap:48px;max-width:1180px;margin:40px auto 0;padding:0 16px}
    .fsk-meta{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:24px}
    .fsk-pill{width:96px;height:28px;border-radius:999px}
    .fsk-keypoints{margin:24px 0 32px;padding:20px;border:1px solid #edf0f4;border-radius:16px}
    .fsk-auth{max-width:440px;margin:24px auto;padding:28px;border:1px solid #edf0f4;border-radius:20px;background:#fff}
    @media (max-width:991px){
        .fsk-grid--4{grid-template-columns:repeat(2,minmax(0,1fr))}
        .fsk-grid--3{grid-template-columns:repeat(2,minmax(0,1fr))}
        .fsk-cols--left,.fsk-cols--right{grid-template-columns:minmax(0,1fr)}
        .fsk-cols--left .fsk-side{display:none}
        .fsk-article{grid-template-columns:minmax(0,1fr);max-width:760px;gap:0}
        .fsk-article .fsk-side{display:none}
        .fsk-banner.tall{height:360px}
        .fsk-hero{height:360px}
    }
    @media (max-width:767px){
        .fsk-hero{height:300px}
        .fsk-banner{height:200px}
        .fsk-banner.tall{height:280px;margin:12px 12px 0}
        .fsk-banner.tall .fsk-line.big{height:24px}
        .fsk-banner.tall .w50,.fsk-banner.tall .w40{width:80%}
        .fsk-article{margin-top:28px}
        .fsk-pill{width:72px}
        .fsk-search{margin-top:-36px;padding:14px}
        .fsk--home .fsk-search{margin-top:-70px}
        .fsk-tabs{overflow:hidden}
        .fsk-tab{flex:0 0 76px;height:36px}
        .fsk-fields{flex-direction:column}
        .fsk-field{flex:none;height:52px}
        .fsk-btn{flex:none;height:48px}
        .fsk-grid--3,.fsk-grid--4{grid-template-columns:minmax(0,1fr)}
        .fsk-gallery{grid-template-columns:minmax(0,1fr);grid-template-rows:240px}
        .fsk-gallery .fsk-b:not(:first-child){display:none}
        .fsk-gallery .fsk-b:first-child{grid-row:auto}
        .fsk-title{width:60%}
    }
    html.dark body{background:#0e1525}
    html.dark .fsk,html.dark .fsk-header{--fsk-base:#1c263b;--fsk-shine:#243049}
    html.dark :is(.fsk-header,.fsk-search,.fsk-card,.fsk-side,.fsk-auth){background:#141d30;border-color:#26324a}
    html.dark .fsk-banner .fsk-b{--fsk-base:#243049;--fsk-shine:#2b3852}
</style>
