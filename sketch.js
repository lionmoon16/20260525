let rainData = [];
let lastUpdateTime = "";
let errorMessage = "";

// Mappa 相關變數
let mappa;
let myMap;
let canvas;

// 地圖設定 (台北市中心座標與預設樣式)
const options = {
  lat: 25.0330, // 台北市中心緯度
  lng: 121.5654, // 台北市中心經度
  zoom: 12,
  style: 'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png' // 深色地圖樣式
  // 也可以嘗試 OpenStreetMap: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
};

const originalUrl = 'https://wic.gov.taipei/OpenData/API/Rain/Get?stationNo=&loginId=open_rain&dataKey=85452C1D';
// 更換為 corsproxy.io，這通常比 allorigins 更穩定
const proxyUrl = 'https://corsproxy.io/?';

function setup() {
  canvas = createCanvas(windowWidth, windowHeight); // 將 canvas 實例儲存起來
  mappa = new Mappa('Leaflet'); // 初始化 Mappa，使用 Leaflet 作為底層地圖
  myMap = mappa.tileMap(options); // 建立地圖實例
  myMap.overlay(canvas); // 將 p5.js 畫布疊加在地圖上方

  fetchData(); // 初始載入資料
  setInterval(fetchData, 600000); // 每 10 分鐘自動更新一次資料

  // 當地圖移動或縮放時，重新繪製測站標記
  myMap.onChange(drawStations);
}

function draw() {
  clear(); // 清除 p5.js 畫布上的舊繪圖，因為地圖會持續更新
  
  fill(255);
  noStroke();
  textSize(24);
  textAlign(LEFT, TOP);
  text("台北市即時雨量監測 (API 介接)", 30, 45);
  
  textSize(14);
  fill(150);
  text(`最後更新時間: ${lastUpdateTime}`, 30, 75);
  text(`取得測站數量: ${rainData.length} (來源: 台北市政府 Open Data)`, 30, 95);

  if (errorMessage) {
    fill(255, 50, 50);
    text(`錯誤: ${errorMessage}`, 30, 130);
    return;
  }

  if (rainData.length === 0 && !errorMessage) {
    fill(255, 200, 0);
    text("正在透過 CORS 代理伺服器讀取即時資料...", 30, 130);
    return;
  }
  drawStations();
}

function fetchData() {
  // 加入時間戳記避免快取舊的錯誤資料
  const targetUrl = proxyUrl + encodeURIComponent(originalUrl) + '&t=' + Date.now();
  
  // 使用 loadJSON，並加入錯誤處理回呼
  loadJSON(targetUrl, (response) => {
    let data = response;
    
    // 預防萬一：如果代理伺服器回傳的是字串，則手動解析
    if (typeof response === 'string') {
      try {
        data = JSON.parse(response);
      } catch (e) {
        errorMessage = "資料格式解析失敗";
        return;
      }
    }

    // 判斷台北市 API 常見的兩種結構
    if (Array.isArray(data)) {
      rainData = data;
    } else if (data && data.Data && Array.isArray(data.Data)) {
      rainData = data.Data;
    } else {
      errorMessage = "找不到雨量資料陣列";
      console.log("收到未知格式:", data);
    }
    
    lastUpdateTime = new Date().toLocaleString();
    errorMessage = ""; // 成功後清除錯誤訊息
  }, (err) => {
    errorMessage = "代理伺服器連線失敗，請檢查網路或稍後再試";
    console.error("Fetch Error:", err);
    rainData = []; // 錯誤時清空資料
    drawStations(); // 清空資料後也重新繪製 (會顯示無資料)
  });
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  myMap.map.invalidateSize(); // 告訴 Leaflet 地圖尺寸已改變
  drawStations(); // 畫布尺寸改變後，重新繪製測站
}

// 獨立的函數來繪製所有測站的標記
function drawStations() {
  // 只有在有資料且沒有錯誤時才繪製
  if (rainData.length === 0 || errorMessage) {
    return;
  }

  // 由於 draw() 函數會持續呼叫 clear()，這裡不需要再次 clear()
  // 但如果 draw() 不持續運行，則這裡需要 clear()

  let hoveredInfo = null;

  for (let i = 0; i < rainData.length; i++) {
    let station = rainData[i];
    let rainVal = 0;

    // 欄位容錯處理：API 可能回傳 rain 或 rain_1hr
    if (station.rain !== undefined && station.rain !== "") {
      rainVal = parseFloat(station.rain);
    } else if (station.rain_1hr !== undefined) {
      rainVal = parseFloat(station.rain_1hr);
    }

    // 取得測站的經緯度，並處理可能的欄位名稱差異
    let lat = parseFloat(station.latitude || station.LATITUDE);
    let lng = parseFloat(station.longitude || station.LONGITUDE);

    // 檢查經緯度是否有效
    if (isNaN(lat) || isNaN(lng)) {
      // console.warn(`測站 ${station.stationName || station.STATION_NAME} 缺少有效座標，無法在地圖上顯示.`);
      continue; // 跳過無效座標的測站
    }

    // 將經緯度轉換為 p5.js 畫布上的像素座標
    const pos = myMap.latLngToPixel(lat, lng);
    
    // 計算圓點半徑
    let radius = 10 + rainVal * 2;

    // 檢查滑鼠是否懸停在圓點上
    let d = dist(mouseX, mouseY, pos.x, pos.y);
    let isHovered = d < radius / 2 + 5; // 增加 5 像素的感應範圍

    // 繪製測站標記 (圓形)
    noStroke();
    if (isHovered) {
      fill(255, 255, 0, 200); // 懸停時顯示黃色
      hoveredInfo = {
        x: pos.x,
        y: pos.y,
        name: (station.stationName || station.STATION_NAME || "未知").trim(),
        val: rainVal.toFixed(1),
        r: radius
      };
    } else {
      fill(rainVal > 0 ? color(0, 190, 255, 180) : color(160, 100)); // 有雨亮藍色，無雨半透明灰色
    }
    ellipse(pos.x, pos.y, radius, radius); // 圓形大小依雨量調整
  }

  // 最後再繪製提示框，確保它在所有圓點上方
  if (hoveredInfo) {
    drawTooltip(hoveredInfo);
  }
}

function drawTooltip(info) {
    fill(0, 0, 0, 180);
    rect(info.x - 60, info.y - 55, 120, 40, 5);
    fill(255);
    textSize(14);
    textAlign(CENTER, BOTTOM);
    text(`${info.name}: ${info.val} mm`, info.x, info.y - info.r/2 - 10);
}
