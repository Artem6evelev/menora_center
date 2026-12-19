import { draw } from './draw.mjs';

// This static template never receives interpolated lesson data.
const markup = t => `
  <section class="mc-pane">
    <header><div><p>MENORAH CENTER</p><h2>${t('Обложка урока', 'Lesson cover', 'תמונת השיעור')}</h2></div>
      <button type="button" class="mc-x" data-ui="close" aria-label="${t('Закрыть редактор', 'Close editor', 'סגירת העורך')}">×</button>
    </header>
    <div class="mc-grid">
      <div class="mc-stage">
        <div class="mc-row"><b>${t('Предпросмотр', 'Preview', 'תצוגה מקדימה')}</b><span>1280 × 720 · 16:9</span></div>
        <canvas data-ui="preview" width="1280" height="720" tabindex="0" aria-label="${t('Обложка. Для смещения фотографии используйте стрелки.', 'Cover. Move the photo with the arrow keys.', 'תמונה. להזזה השתמשו במקשי החצים.')}"></canvas>
        <div class="mc-row mc-photo">
          <button type="button" data-ui="pick">${t('+ Добавить фото', '+ Add photo', '+ הוספת תמונה')}</button>
          <input hidden data-ui="file" type="file" accept="image/jpeg,image/png,image/webp" aria-label="${t('Фотография для обложки', 'Cover photo', 'צילום לתמונה')}">
          <button type="button" hidden data-ui="remove">${t('Убрать фото', 'Remove photo', 'הסרת תמונה')}</button>
        </div>
        <div data-ui="crop" hidden>
          <label class="mc-zoom">${t('Масштаб', 'Zoom', 'הגדלה')}<input type="range" min="100" max="300" step="1" value="100" data-ui="zoom"><span data-ui="scale">100%</span></label>
          <div class="mc-row"><button type="button" data-ui="rotate">${t('↻ Повернуть на 90°', '↻ Rotate 90°', '↻ סיבוב 90°')}</button><button type="button" data-ui="center">${t('По центру', 'Center', 'מרכוז')}</button></div>
          <p>${t('Перетащите фото или используйте стрелки.', 'Drag the photo or use the arrow keys.', 'גררו את התמונה או הזיזו אותה עם החצים.')}</p>
        </div>
        <p data-ui="tip">${t('Подойдут JPG, PNG или WebP до 10 МБ. Можно оставить иллюстрацию.', 'JPG, PNG or WebP up to 10 MB. You can keep the illustration.', 'JPG, PNG או WebP עד 10 מ״ב. אפשר להשאיר את האיור.')}</p>
      </div>
      <div class="mc-fields">
        <fieldset><legend>${t('Оформление', 'Style', 'עיצוב')}</legend>
          <div class="mc-styles">
            <button type="button" data-theme-id="0" aria-pressed="true"><i></i>${t('Сапфир', 'Sapphire', 'ספיר')}</button>
            <button type="button" data-theme-id="1" aria-pressed="false"><i></i>${t('Песок', 'Sand', 'חול')}</button>
            <button type="button" data-theme-id="2" aria-pressed="false"><i></i>${t('Гранат', 'Garnet', 'רימון')}</button>
          </div>
        </fieldset>
        <label>${t('Заголовок', 'Headline', 'כותרת')}<textarea data-ui="title" dir="auto" rows="3" maxlength="160" placeholder="${t('Название урока', 'Lesson title', 'שם השיעור')}"></textarea></label>
        <label>${t('Лектор', 'Lecturer', 'מרצה')}<input data-ui="author" type="text" dir="auto" maxlength="80" placeholder="${t('Имя лектора', 'Lecturer name', 'שם המרצה')}"></label>
        <label>${t('Тема', 'Topic', 'נושא')}<input data-ui="topic" type="text" dir="auto" maxlength="46" placeholder="${t('Например, Тора', 'For example, Torah', 'לדוגמה, תורה')}"></label>
        <p>${t('Текст на обложке можно сократить. Название урока и профиль автора останутся прежними.', 'Shorten the cover text without changing the lesson title or lecturer profile.', 'ניתן לקצר את הטקסט בתמונה ללא שינוי שם השיעור או פרופיל המרצה.')}</p>
      </div>
    </div>
    <footer>
      <div role="status" aria-live="polite" data-ui="status"></div>
      <button type="button" data-ui="download">${t('Скачать JPG', 'Download JPG', 'הורדת JPG')}</button>
      <button type="button" data-ui="apply" class="mc-primary">${t('Использовать обложку', 'Use cover', 'שימוש בתמונה')}</button>
    </footer>
  </section>`;

function decode(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Не удалось прочитать изображение.'));
    image.src = src;
  });
}
function exportFile(canvas) {
  return new Promise((resolve,reject) => {
    canvas.toBlob(blob => {
      if (!blob || blob.type !== 'image/jpeg') return reject(new Error('Экспорт не удался.'));
      resolve(new File([blob], 'menorah-lesson.jpg', {type:blob.type}));
    },'image/jpeg',.94);
  });
}
const bound = n => Math.min(1,Math.max(0,n));

export function mountCover(root, options = {}) {
  root.classList.add('mc-cover');
  const t = (ru, en, he) => options.lang === 'en' ? en : options.lang === 'he' ? he : ru;
  root.innerHTML = markup(t);
  const ui = Object.fromEntries([...root.querySelectorAll('[data-ui]')].map(el=>[el.dataset.ui,el]));
  const signal = new AbortController();
  function on(node, event, callback) { node.addEventListener(event,callback,{signal:signal.signal}); }
  const values = {theme:0, zoom:1, px:.5, py:.5, rotation:0};
  let photo=null, logo=null, request=0, pending=false, reading=false, invalid=false;
  let range={x:0,y:0}, drag, loadingMark=false;
  const initial=options.initial;
  const canvas = ui.preview;
  const message = (text, bad=false) => {ui.status.textContent=text;ui.status.dataset.error=String(bad);};
  const updateBusy = () => {
    const disabled = pending || reading || loadingMark || !ui.title.value.trim() || invalid;
    ui.apply.disabled = ui.download.disabled = disabled;
    ui.close.disabled=pending;
    root.querySelector('.mc-grid').inert=pending;
    ui.apply.textContent = pending ? t('Подготовка…', 'Preparing…', 'בהכנה…') : t('Использовать обложку', 'Use cover', 'שימוש בתמונה');
  };
  const paint = () => {
    if (signal.signal.aborted) return;
    try {
      range=draw(canvas,{...values, placeholder:t('Название урока', 'Lesson title', 'שם השיעור'), title:ui.title.value,author:ui.author.value,topic:ui.topic.value},photo,logo);
      invalid=false;
    } catch {
      invalid=true;
      message(t('Не удалось собрать обложку. Сократите текст или смените фотографию.', 'Could not create the cover. Shorten the text or choose another photo.', 'יצירת התמונה נכשלה. קצרו את הטקסט או בחרו צילום אחר.'),true);
    }
    updateBusy();
  };
  const change=()=>{message('');paint();};
  for (const name of ['title','author','topic']) {
    ui[name].value=String(initial?.[name] ?? options[name] ?? '').trim().slice(0,ui[name].maxLength);
    on(ui[name],'input',change);
  }
  if(!initial && String(options.title || '').trim().length>ui.title.maxLength)message(t('Проверьте сокращённый заголовок.', 'Please check the shortened headline.', 'יש לבדוק את הכותרת המקוצרת.'));
  const linked = typeof options.onApply==='function';
  ui.apply.hidden = !linked;
  if(!linked) ui.download.classList.add('mc-primary');
  ui.close.hidden = !options.onClose;
  on(ui.close,'click',()=>{if(!pending)options.onClose?.();});
  if(options.logo) {
    const src=String(options.logo);
    if(src.startsWith('/logos/')||src.startsWith('data:image/')) {
      loadingMark=true;
      decode(src).then(image=>{logo=image;}).catch(()=>{
        message(t('Не удалось загрузить логотип. Останется название центра.', 'Logo unavailable. The center name will still appear.', 'טעינת הסמל נכשלה. שם המרכז יישאר.'),true);
      }).finally(()=>{loadingMark=false;paint();});
    }
  }
  const presets=[...root.querySelectorAll('[data-theme-id]')];
  presets.forEach((node,i)=>on(node,'click',()=>{
    values.theme=i;
    presets.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    change();
  }));
  const resetPosition=()=>{
    values.px=values.py=.5;values.zoom=1;
    ui.zoom.value='100';ui.scale.textContent='100%';
    change();
  };
  function setPhoto(image) {
    photo=image;drag=null;values.rotation=0;canvas.dataset.photo=String(!!image);
    ui.pick.textContent=image?t('Заменить фото', 'Replace photo', 'החלפת תמונה'):t('+ Добавить фото', '+ Add photo', '+ הוספת תמונה');
    ui.remove.hidden=ui.crop.hidden=!image;ui.tip.hidden=!!image;
    resetPosition();
  }
  if(initial) {
    if(initial.photo) setPhoto(initial.photo);
    values.rotation=initial.rotation || 0;
    values.theme=presets[initial.theme]?initial.theme:0;
    presets.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===values.theme)));
    values.px=bound(initial.px);values.py=bound(initial.py);
    values.zoom=Math.min(3,Math.max(1,initial.zoom));
    ui.zoom.value=String(Math.round(values.zoom*100));ui.scale.textContent=ui.zoom.value+'%';
  }
  on(ui.pick,'click',()=>ui.file.click());
  on(ui.file,'change',()=>{
    const file=ui.file.files?.[0];
    ui.file.value='';
    if(file) void loadPhoto(file);
  });
  async function loadPhoto(file){
    const id=++request;
    reading=false;updateBusy();
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)
      return message(t('Выберите JPG, PNG или WebP до 10 МБ.', 'Choose a JPG, PNG or WebP up to 10 MB.', 'בחרו JPG, PNG או WebP עד 10 מ״ב.'),true);
    reading=true;updateBusy();message(t('Загружаем фото…', 'Loading photo…', 'טעינת תמונה…'));
    const src=URL.createObjectURL(file);
    try {
      const head = new Uint8Array(await file.slice(0,12).arrayBuffer());
      const sig=String.fromCharCode(...head);
      if(!(sig.startsWith('\xff\xd8\xff')||sig.startsWith('\x89PNG\r\n\x1a\n')||
        (sig.startsWith('RIFF')&&sig.substring(8)==='WEBP')))throw new Error('format');
      const image=await decode(src);
      if(id!==request || signal.signal.aborted)return;
      if(!image.naturalWidth || !image.naturalHeight || image.naturalWidth*image.naturalHeight>36000000)
        return message(t('Выберите фотографию до 36 мегапикселей.', 'Choose a photo up to 36 megapixels.', 'בחרו תמונה עד 36 מגה פיקסל.'),true);
      setPhoto(image);
    } catch {if(id===request)message(t('Не удалось загрузить фото. Выберите другое изображение.', 'Could not load photo. Choose another image.', 'לא ניתן לטעון את התמונה. בחרו תמונה אחרת.'),true);}
    finally {URL.revokeObjectURL(src); if(id===request){reading=false;updateBusy();}}
  }
  if(!initial && options.initialPhoto) void loadPhoto(options.initialPhoto);
  on(ui.rotate,'click',()=>{
    values.rotation=(values.rotation+1)%4;
    const oldX=values.px;
    values.px=1-values.py;values.py=oldX;
    drag=null;
    change();
  });
  on(ui.remove,'click',()=>{request++;reading=false;setPhoto(null);});
  on(ui.center,'click',resetPosition);
  on(ui.zoom,'input',()=>{values.zoom=Number(ui.zoom.value)/100;ui.scale.textContent=ui.zoom.value+'%';change();});
  on(canvas,'pointerdown',e=>{
    if(!photo || !e.isPrimary || e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,px:values.px,py:values.py};
    canvas.setPointerCapture(e.pointerId);
  });
  on(canvas,'pointermove',e=>{
    if(!drag || drag.id!==e.pointerId)return;
    const bounds=canvas.getBoundingClientRect();
    if(range.x>0) values.px=bound(drag.px-(e.clientX-drag.x)*1280/bounds.width/range.x);
    if(range.y>0) values.py=bound(drag.py-(e.clientY-drag.y)*720/bounds.height/range.y);
    paint();
  });
  for(const evt of ['lostpointercapture','pointercancel','pointerup'])on(canvas,evt,()=>{drag=null;});
  on(canvas,'keydown',e=>{
    if(!photo || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const delta=e.shiftKey ? 0.1 : 0.025;
    values.px=bound(values.px+({ArrowLeft:delta,ArrowRight:-delta}[e.key]||0));
    values.py=bound(values.py+({ArrowUp:delta,ArrowDown:-delta}[e.key]||0));
    change();
  });
  async function send(apply) {
    if (pending||reading||loadingMark||invalid||!ui.title.value.trim())return;
    pending=true;updateBusy();message(apply?t('Готовим обложку…', 'Preparing cover…', 'התמונה בהכנה…'):t('Создаём JPG…', 'Creating JPG…', 'יצירת JPG…'));
    try {
      const file=await exportFile(canvas);
      if(signal.signal.aborted)return;
      if(apply) {
        await options.onApply(file, {
          ...values, photo, title:ui.title.value, author:ui.author.value, topic:ui.topic.value,
        });
        if(signal.signal.aborted)return;
        message(t('Обложка добавлена в форму урока.', 'Cover added to the lesson form.', 'התמונה נוספה לטופס השיעור.'));
        options.onClose?.();
      } else {
        const a=document.createElement('a');
        a.href=URL.createObjectURL(file);a.download=file.name;
        document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        message(t('JPG готов. Размер 1280 × 720.', 'JPG ready. Size 1280 × 720.', 'קובץ JPG מוכן בגודל 1280 × 720.'));
      }
    } catch {message(apply?t('Не удалось применить обложку. Повторите попытку.', 'Could not apply the cover. Try again.', 'הוספת התמונה נכשלה. נסו שוב.'):t('Не удалось скачать обложку.', 'Could not download the cover.', 'הורדת התמונה נכשלה.'),true);}
    finally {pending=false;updateBusy();}
  }
  on(ui.apply,'click',()=>send(true));
  on(ui.download,'click',()=>send(false));
  paint();
  return {isBusy:()=>pending,destroy(){signal.abort();request++;photo=null;logo=null;root.replaceChildren();}};
}
