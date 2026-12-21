// surPrincipale (facultatif) impose la couleur du texte posé sur la principale.
// Gabarit commun des chartes : 8 blocs, même ordre, même place. Seules les valeurs changent.
// charteHTML(valeurs) renvoie le HTML ; il manque une valeur ? Le bloc l'affiche à sa place.
const CHARTE_BLOCS = ['Logo', 'Couleurs', 'Typographie', 'Espacement', 'Formes', 'Icônes', 'Composants', 'Ton'];

const CHARTE_CSS = `
.ch{container-type:inline-size;font:14px/1.45 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif}
.ch *{box-sizing:border-box;min-width:0;margin:0}
.ch-g{display:grid;gap:10px;grid-template-columns:repeat(6,minmax(0,1fr));grid-template-areas:"lo lo co co co co" "ty ty ty es es es" "fo fo ic ic cp cp" "to to to to to to"}
.ch section{margin:0;border-radius:10px;padding:16px;background:var(--chf);color:var(--cht);border:1px solid color-mix(in srgb,var(--cht) 12%,transparent);min-height:150px;display:flex;flex-direction:column;gap:12px}
.ch h3{font:500 13px/1 inherit;font-size:13px;opacity:.65}
.ch-lo{grid-area:lo}.ch-co{grid-area:co}.ch-ty{grid-area:ty}.ch-es{grid-area:es}.ch-fo{grid-area:fo}.ch-ic{grid-area:ic}.ch-cp{grid-area:cp}.ch-to{grid-area:to;min-height:0!important}
.ch-lo div{flex:1;display:flex;align-items:center;gap:12px;font-size:22px}
.ch-lo i{width:52px;height:52px;display:grid;place-items:center;background:var(--ch1);color:var(--ch1t);font-style:normal;font-size:26px;flex:none}
.ch-co div{flex:1;display:grid;grid-template-columns:2fr 1fr 1fr 1fr 1fr 1fr;border-radius:6px;overflow:hidden;border:1px solid color-mix(in srgb,var(--cht) 12%,transparent)}
.ch-co label{padding:10px 8px;display:flex;flex-direction:column;justify-content:flex-end;font-size:12px;font-weight:400;position:relative;min-height:84px}
.ch-co input{position:absolute;inset:0;width:100%;height:100%;min-height:0;opacity:0;cursor:pointer;padding:0}
.ch-co label:focus-within{outline:3px solid currentColor;outline-offset:-5px}
.ch-ty b{font-size:34px;line-height:1;font-weight:inherit;overflow-wrap:anywhere}
.ch-ty p{font-size:15px}.ch-ty small{margin-top:auto;opacity:.65;font-size:12px}
.ch-es div{flex:1;display:flex;align-items:flex-end;gap:8px}.ch-es span{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;flex:none}
.ch-es i{display:block;background:var(--ch1)}
.ch-fo div{flex:1;display:flex;gap:12px;align-items:center}.ch-fo i{flex:1;max-width:76px;aspect-ratio:1;border:1.5px solid var(--ch1);background:color-mix(in srgb,var(--ch1) 10%,transparent)}
.ch-fo i+i{border:0;background:var(--chs)}
.ch-ic div{flex:1;display:flex;gap:16px;align-items:center;flex-wrap:wrap}.ch-ic svg{width:28px;height:28px;fill:none;stroke:currentColor}
.ch-cp div{flex:1;display:flex;flex-direction:column;gap:8px;justify-content:center;align-items:flex-start}
.ch-cp b,.ch-cp em{font-style:normal;padding:8px 14px;font-size:14px;font-weight:600}
.ch-cp b{background:var(--ch1);color:var(--ch1t)}.ch-cp em{border:1px solid color-mix(in srgb,var(--cht) 30%,transparent)}
.ch-cp u{text-decoration:none;font-size:12px;padding:3px 8px;background:var(--ch3);color:var(--ch3t)}
.ch-to div{display:grid;grid-template-columns:1fr 1fr;gap:16px;font-size:16px}.ch-to s{opacity:.55}
.ch mark{background:#ffcc00;color:#000;padding:2px 6px;border-radius:3px;align-self:flex-start}
@container (max-width:420px){.ch-co div{grid-template-columns:repeat(3,1fr)}}
@container (max-width:640px){.ch-g{grid-template-areas:"lo lo lo lo lo lo" "co co co co co co" "ty ty ty ty ty ty" "es es es es es es" "fo fo fo ic ic ic" "cp cp cp cp cp cp" "to to to to to to"}}
`;

// Noir ou blanc, selon ce qui se lit le mieux.
function charteTexte(hex) {
  const l = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * l[0] + .7152 * l[1] + .0722 * l[2] > .179 ? '#0d0d0f' : '#ffffff';
}

function charteHTML(c, modifiable = false) {
  const e = s => String(s).replace(/[&<>"']/g, x => '&#' + x.charCodeAt(0) + ';');
  const hex = v => /^#[0-9a-f]{6}$/i.test(v ?? '');
  const noms = { principale: 'Principale', secondaire: 'Seconde', accent: 'Accent', fond: 'Fond', surface: 'Surface', texte: 'Texte' };
  const k = c.couleurs ?? {}, v = n => hex(k[n]) ? k[n] : { fond: '#FFFFFF', texte: '#17171A' }[n] ?? '#D0D0D6', sur = hex(k.surPrincipale) ? k.surPrincipale : charteTexte(v('principale'));
  const manque = [
    !c.nom && 'nom', false, !c.typo && 'typo', false, c.rayon == null && 'rayon', !c.trait && 'trait', (!hex(k.principale) || c.rayon == null) && 'couleurs, rayon', !c.ton && 'ton',
  ];
  manque[1] = Object.keys(noms).filter(n => !hex(k[n])).join(', ');
  manque[3] = !c.espace && 'espace';
  const corps = [
    () => `<div style="font-family:${e(c.typo?.titre ?? 'inherit')};font-weight:${+c.typo?.graisse || 700}"><i style="border-radius:${+c.rayon * 1.5}px">${e(c.sigle ?? c.nom[0])}</i>${e(c.nom)}</div>`,
    () => `<div>${Object.keys(noms).map(n => `<label style="background:${v(n)};color:${n === 'principale' ? sur : charteTexte(v(n))}">${noms[n]}<span>${v(n)}</span>${modifiable ? `<input type="color" value="${v(n)}" data-couleur="${n}" aria-label="${noms[n]}">` : ''}</label>`).join('')}</div>`,
    () => `<b style="font-family:${e(c.typo.titre)};font-weight:${+c.typo.graisse}">${e(c.nom)}</b><p style="font-family:${e(c.typo.texte)}">Voix ambiguë d’un cœur qui préfère les jattes de kiwis. 0123456789</p><small>${e(c.typo.titre.split(',')[0].replace(/["']/g, ''))} ${+c.typo.graisse}, ${e(c.typo.texte.split(',')[0].replace(/["']/g, ''))}</small>`,
    () => `<div>${[1, 2, 3, 4, 6, 8, 12].map(n => `<span><i style="width:${n * c.espace}px;height:${n * c.espace}px"></i>${n * c.espace}</span>`).join('')}</div>`,
    () => `<div><i style="border-radius:${+c.rayon}px"></i><i style="border-radius:${+c.rayon}px;box-shadow:${e(c.ombre ?? 'none')}"></i><span>${+c.rayon} px</span></div>`,
    () => `<div>${['M4 11l8-7 8 7v9H4z', 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4', 'M12 5v14M5 12h14', 'M5 12l5 5 9-10'].map(d => `<svg viewBox="0 0 24 24" aria-hidden="true" stroke-width="${+c.trait}" stroke-linecap="${c.rayon > 3 ? 'round' : 'butt'}" stroke-linejoin="${c.rayon > 3 ? 'round' : 'miter'}"><path d="${d}"/></svg>`).join('')}</div>`,
    () => `<div style="font-family:${e(c.typo?.texte ?? 'inherit')}"><b style="border-radius:${+c.rayon}px">Enregistrer</b><em style="border-radius:${+c.rayon}px">Annuler</em><u style="border-radius:${+c.rayon / 2}px">Nouveau</u></div>`,
    () => `<div style="font-family:${e(c.typo?.texte ?? 'inherit')}"><p>${e(c.ton.oui)}</p><s>${e(c.ton.non)}</s></div>`,
  ];
  const cls = ['lo', 'co', 'ty', 'es', 'fo', 'ic', 'cp', 'to'];
  return `<div class="ch" style="--ch1:${v('principale')};--ch1t:${sur};--ch3:${v('accent')};--ch3t:${charteTexte(v('accent'))};--chf:${v('fond')};--chs:${v('surface')};--cht:${v('texte')}"><div class="ch-g">${CHARTE_BLOCS.map((b, i) => `<section class="ch-${cls[i]}"><h3>${b}</h3>${manque[i] ? `<mark>À remplir : ${manque[i]}</mark>` : corps[i]()}</section>`).join('')}</div></div>`;
}
document.head.append(Object.assign(document.createElement('style'), { textContent: CHARTE_CSS }));
