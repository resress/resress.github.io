(() => {
  'use strict';

  const specs = {
    hero: ['hero.png',512,640],
    heroGirl: ['hero-girl.png',512,640],
    equipmentIcons: ['equipment-icons.png',640,256],
    wornGear: ['worn-gear.png',384,864],
    npcs: ['npcs.png',512,160],
    monsters: ['monsters.png',768,320],
    terrain: ['terrain.png',384,256],
    props: ['props.png',960,384]
  };
  const images = {};
  const art = {images, status:'loading', error:null, ready:null};
  const loads = Object.entries(specs).map(([id,[filename,width,height]]) => new Promise((resolve,reject) => {
    const image = new Image();
    images[id] = image;
    image.onload = () => {
      if (image.naturalWidth !== width || image.naturalHeight !== height) {
        reject(new Error(filename + ' 圖片尺寸不符：預期 ' + width + '×' + height + '。'));
        return;
      }
      resolve(image);
    };
    image.onerror = () => reject(new Error('無法載入圖片 assets/' + filename + '，請保留完整資料夾後重新開啟。'));
    image.src = new URL('assets/' + filename, document.currentScript?.src || document.baseURI).href;
  }));
  art.ready = Promise.all(loads).then(() => {
    art.status = 'ready';
    return art;
  }, error => {
    art.status = 'error';
    art.error = error;
    throw error;
  });
  window.HealthArt = art;
})();
