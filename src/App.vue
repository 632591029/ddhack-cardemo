<template>
  <div class="app">
    <h2>快车司机身份验证系统</h2>
    <div class="mode-indicator">
      {{ devMode ? '🧪 开发模式 (Mock数据)' : '🌐 生产模式 (真实API)' }}
    </div>

    <!-- 步骤进度 -->
    <div class="steps-progress">
      <div 
        v-for="(step, index) in captureSteps" 
        :key="index"
        :class="{ 
          'step': true, 
          'active': index === currentStep, 
          'completed': isStepCompleted(index)
        }"
      >
        <span class="step-number">{{ index + 1 }}</span>
        <span class="step-title">{{ step.title }}</span>
      </div>
    </div>

    <!-- 当前步骤说明 -->
    <div v-if="currentStep < captureSteps.length" class="current-instruction">
      <h3>{{ captureSteps[currentStep].title }}</h3>
      
      <!-- 子步骤进度 -->
      <div v-if="captureSteps[currentStep].subSteps.length > 0" class="substeps-progress">
        <div class="substep-title">
          第{{ currentSubStep + 1 }}个角度 / 共{{ captureSteps[currentStep].subSteps.length }}个角度
        </div>
        <div class="substep-dots">
          <span 
            v-for="(subStep, index) in captureSteps[currentStep].subSteps"
            :key="index"
            :class="{ 
              'dot': true, 
              'active': index === currentSubStep,
              'completed': getSubStepPhotos(currentStep, index).length > 0
            }"
          ></span>
        </div>
      </div>
      
      <!-- 当前指令 -->
      <p>{{ getCurrentInstruction() }}</p>
      
      <!-- 子步骤统计 -->
      <div v-if="captureSteps[currentStep].subSteps.length > 0" class="substep-stats">
        已完成角度: {{ getCompletedSubSteps(currentStep) }} / {{ captureSteps[currentStep].subSteps.length }}
      </div>
    </div>

    <!-- 摄像头视频流 -->
    <div class="camera-container">
      <video ref="video" autoplay playsinline class="camera-video"></video>
      <canvas ref="canvas" class="camera-canvas" style="display:none;"></canvas>
    </div>

    <div class="control-buttons">
      <button 
        @click="startCurrentStep" 
        v-if="currentStep < captureSteps.length"
        class="primary-button"
      >
        开始第{{ currentStep + 1 }}步拍摄
      </button>
      <div class="secondary-buttons">
        <button @click="stopCamera" class="secondary-button">停止拍摄</button>
        <button 
          @click="voiceEnabled = !voiceEnabled" 
          :class="{ 'voice-button': true, 'active': voiceEnabled }"
        >
          {{ voiceEnabled ? '🔊' : '🔇' }}
        </button>
        <button 
          @click="devMode = !devMode" 
          :class="{ 'dev-mode-button': true, 'active': devMode }"
        >
          {{ devMode ? '🧪 Mock' : '🌐 真实' }}
        </button>
        <button 
          @click="switchCamera" 
          v-if="stream"
          class="camera-switch-button"
        >
          🔄 {{ currentFacingMode === 'user' ? '切换后置' : '切换前置' }}
        </button>
        <button @click="resetProcess" v-if="currentStep > 0" class="secondary-button">
          重新开始
        </button>
      </div>
    </div>

    <p>状态：{{ statusMsg }}</p>
    <div v-if="devMode" class="dev-notice">
      ⚠️ 开发模式：使用Mock数据，不消耗API次数
    </div>

    <!-- 已采集的照片 -->
    <div v-if="capturedPhotos.length > 0" class="captured-photos">
      <h3>已采集照片 ({{ capturedPhotos.length }}张)：</h3>
      
      <!-- 按步骤分组显示照片 -->
      <div v-for="stepIndex in getCompletedSteps()" :key="stepIndex" class="step-photos">
        <h4>{{ captureSteps[stepIndex].title }}</h4>
        <div class="photo-grid">
          <div 
            v-for="photo in getStepPhotos(stepIndex)" 
            :key="photo.timestamp" 
            class="photo-item"
          >
            <img :src="photo.dataUrl" :alt="photo.stepTitle" class="photo-thumbnail" />
            <p>{{ photo.subStepTitle || photo.stepTitle }}</p>
            <span v-if="photo.angle" class="photo-angle">{{ getAngleText(photo.angle) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 完成状态 -->
    <div v-if="currentStep >= captureSteps.length" class="completion">
      <h3>🎉 身份验证完成！</h3>
      <button @click="generateAuditPackage">生成审核包</button>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { mockFaceDetection, mockCarDetection, MOCK_CONFIG } from "../mock-data.js";

const video = ref(null);
const canvas = ref(null);
const screenshot = ref(null);
const statusMsg = ref("等待操作...");
const voiceEnabled = ref(true);
const currentStep = ref(0);
const capturedPhotos = ref([]);
const devMode = ref(MOCK_CONFIG.enabled); // 开发模式开关
const currentSubStep = ref(0); // 当前子步骤
const currentFacingMode = ref('user'); // 当前摄像头模式
let stream = null;
let timer = null;

// 拍照步骤配置（支持子步骤）
const captureSteps = [
  {
    title: "司机正面自拍",
    instruction: "请将手机举起，确保您的面部清晰可见",
    voicePrompt: "第一步，请正面自拍，确保面部清晰可见",
    detectType: "face_only",
    facingMode: "user",
    subSteps: []
  },
  {
    title: "车辆拍摄",
    instruction: "请拍摄您的车辆，确保车牌清晰可见",
    voicePrompt: "第二步，请拍摄您的车辆，确保车牌和车型清晰",
    detectType: "car_only",
    facingMode: "environment",
    subSteps: []
  },
  {
    title: "周围环境",
    instruction: "请从不同角度拍摄周围环境",
    voicePrompt: "第三步，请从多个角度拍摄周围环境",
    detectType: "landmark",
    facingMode: "environment",
    subSteps: [
      {
        title: "正面环境",
        instruction: "请拍摄正前方的环境和地标",
        voicePrompt: "请拍摄正前方的环境和地标建筑",
        angle: "front"
      },
      {
        title: "左侧环境", 
        instruction: "请向左转，拍摄左侧环境",
        voicePrompt: "请向左转90度，拍摄左侧环境",
        angle: "left"
      },
      {
        title: "右侧环境",
        instruction: "请向右转，拍摄右侧环境", 
        voicePrompt: "请向右转90度，拍摄右侧环境",
        angle: "right"
      },
      {
        title: "后方环境",
        instruction: "请转向后方，拍摄背后环境",
        voicePrompt: "请转向后方，拍摄背后的环境",
        angle: "back"
      }
    ]
  },
  {
    title: "司机与车辆合影",
    instruction: "请从不同角度拍摄您和车辆的合影",
    voicePrompt: "最后一步，请从多个角度拍摄您和车辆的合影",
    detectType: "face_and_car",
    facingMode: "environment",
    subSteps: [
      {
        title: "侧面合影",
        instruction: "请站在车辆侧面，拍摄侧面合影",
        voicePrompt: "请站在车辆侧面，确保人和车都清晰可见",
        angle: "side"
      },
      {
        title: "正面合影",
        instruction: "请站在车辆正面，拍摄正面合影",
        voicePrompt: "请站在车辆正面，拍摄正面合影",
        angle: "front"
      }
    ]
  }
];

// 本地代理服务器地址
const PROXY_SERVER = "http://localhost:3001";

/** 语音播报功能 */
function speak(text) {
  if (!voiceEnabled.value) return;
  
  // 检查浏览器是否支持语音合成
  if ('speechSynthesis' in window) {
    // 停止之前的语音
    window.speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN'; // 设置中文
    utterance.rate = 0.9; // 语速稍慢一点
    utterance.pitch = 1; // 音调
    utterance.volume = 0.8; // 音量
    
    window.speechSynthesis.speak(utterance);
  } else {
    console.warn('浏览器不支持语音合成');
  }
}

/** 获取当前指令文本 */
function getCurrentInstruction() {
  const step = captureSteps[currentStep.value];
  if (step.subSteps.length > 0) {
    return step.subSteps[currentSubStep.value]?.instruction || step.instruction;
  }
  return step.instruction;
}

/** 获取指定步骤的子步骤照片 */
function getSubStepPhotos(stepIndex, subStepIndex) {
  return capturedPhotos.value.filter(photo => 
    photo.stepIndex === stepIndex && photo.subStepIndex === subStepIndex
  );
}

/** 获取已完成的子步骤数量 */
function getCompletedSubSteps(stepIndex) {
  const step = captureSteps[stepIndex];
  if (step.subSteps.length === 0) return 0;
  
  let completed = 0;
  for (let i = 0; i < step.subSteps.length; i++) {
    if (getSubStepPhotos(stepIndex, i).length > 0) {
      completed++;
    }
  }
  return completed;
}

/** 获取已完成的步骤列表 */
function getCompletedSteps() {
  const completed = [];
  for (let i = 0; i < captureSteps.length; i++) {
    if (getStepPhotos(i).length > 0) {
      completed.push(i);
    }
  }
  return completed;
}

/** 获取指定步骤的所有照片 */
function getStepPhotos(stepIndex) {
  return capturedPhotos.value.filter(photo => photo.stepIndex === stepIndex);
}

/** 获取角度文本 */
function getAngleText(angle) {
  const angleMap = {
    'front': '正面',
    'left': '左侧', 
    'right': '右侧',
    'back': '后方',
    'side': '侧面'
  };
  return angleMap[angle] || angle;
}

/** 判断步骤是否完成 */
function isStepCompleted(stepIndex) {
  if (stepIndex < currentStep.value) {
    // 已经过去的步骤，一定是完成的
    return true;
  } else if (stepIndex === currentStep.value) {
    // 当前步骤，永远不显示为完成（正在进行中）
    return false;
  } else {
    // 未来的步骤，肯定未完成
    return false;
  }
}

/** 开始当前步骤的拍摄 */
async function startCurrentStep() {
  if (currentStep.value >= captureSteps.length) return;
  
  const step = captureSteps[currentStep.value];
  currentFacingMode.value = step.facingMode;
  currentSubStep.value = 0; // 重置子步骤
  
  await startCamera();
  
  // 语音提示
  if (step.subSteps.length > 0) {
    speak(`${step.voicePrompt}，共需要${step.subSteps.length}个角度`);
    setTimeout(() => {
      speak(step.subSteps[0].voicePrompt);
    }, 2000);
  } else {
    speak(step.voicePrompt);
  }
}

/** 启动摄像头 */
async function startCamera() {
  try {
    // 移动端优化的摄像头配置
    const constraints = {
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: currentFacingMode.value
      }
    };
    
    stream = await navigator.mediaDevices.getUserMedia(constraints);
    video.value.srcObject = stream;

    const step = captureSteps[currentStep.value];
    
    // 每隔 2 秒截一帧检测
    timer = setInterval(captureAndDetect, 2000);
    
    if (step.subSteps.length > 0) {
      statusMsg.value = `第${currentStep.value + 1}步-角度${currentSubStep.value + 1}：${step.subSteps[currentSubStep.value].title}`;
    } else {
      statusMsg.value = `正在进行第${currentStep.value + 1}步：${step.title}`;
    }
  } catch (error) {
    console.error('摄像头启动失败:', error);
    statusMsg.value = "摄像头启动失败，请检查权限设置";
    speak("摄像头启动失败，请检查权限设置");
  }
}

/** 切换摄像头 */
async function switchCamera() {
  currentFacingMode.value = currentFacingMode.value === 'user' ? 'environment' : 'user';
  
  // 重新启动摄像头
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
  }
  
  await startCamera();
  speak(`已切换到${currentFacingMode.value === 'user' ? '前置' : '后置'}摄像头`);
}

/** 重置流程 */
function resetProcess() {
  stopCamera();
  currentStep.value = 0;
  currentSubStep.value = 0;
  capturedPhotos.value = [];
  screenshot.value = null;
  statusMsg.value = "流程已重置，点击开始第1步拍摄";
  speak("流程已重置，准备重新开始身份验证");
}

/** 关闭摄像头 */
function stopCamera() {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
  }
  clearInterval(timer);
  statusMsg.value = "摄像头已关闭";
  speak("摄像头已关闭");
}

/** 截取当前帧并检测 */
async function captureAndDetect() {
  const ctx = canvas.value.getContext("2d");
  
  // 动态设置canvas尺寸匹配视频
  const videoWidth = video.value.videoWidth || 640;
  const videoHeight = video.value.videoHeight || 480;
  canvas.value.width = videoWidth;
  canvas.value.height = videoHeight;
  
  ctx.drawImage(video.value, 0, 0, videoWidth, videoHeight);
  const dataUrl = canvas.value.toDataURL("image/jpeg", 0.8);
  const base64Data = dataUrl.split(",")[1];

  // 调用人脸检测
  const faceResult = await callFaceDetect(base64Data);
  // 调用车辆检测
  const carResult = await callCarDetect(base64Data);

  console.log("人脸检测结果:", faceResult);
  console.log("车辆检测结果:", carResult);

  // 根据当前步骤进行不同的检测
  const step = captureSteps[currentStep.value];
  let isStepComplete = false;
  let voiceMessage = "";
  
  // 智能判断逻辑：处理复杂环境（多人多车）
  
  // 人脸检测：找到最大、最清晰的人脸（可能是司机）
  let bestFace = null;
  if (faceResult?.result?.face_list?.length > 0) {
    bestFace = faceResult.result.face_list
      .filter(face => face.face_probability > 0.8) // 过滤低质量人脸
      .sort((a, b) => {
        // 按人脸大小和置信度排序，找到最主要的人脸
        const aScore = (a.location.width * a.location.height) * a.face_probability;
        const bScore = (b.location.width * b.location.height) * b.face_probability;
        return bScore - aScore;
      })[0];
  }
  const hasValidFace = bestFace !== null;
  
  // 车辆检测：找到最大、最可能的小汽车
  let bestCar = null;
  if (carResult?.vehicle_info?.length > 0) {
    bestCar = carResult.vehicle_info
      .filter(vehicle => vehicle.type === 'car' && vehicle.probability > 0.7) // 只要小汽车
      .sort((a, b) => {
        // 按车辆大小和置信度排序，找到最主要的车辆
        const aScore = (a.location.width * a.location.height) * a.probability;
        const bScore = (b.location.width * b.location.height) * b.probability;
        return bScore - aScore;
      })[0];
  }
  const hasValidCar = bestCar !== null;
  
  // 调试信息
  if (faceResult?.result?.face_num > 1) {
    console.log(`检测到${faceResult.result.face_num}个人脸，选择最佳人脸:`, bestFace);
  }
  if (carResult?.vehicle_info?.length > 1) {
    console.log(`检测到${carResult.vehicle_info.length}辆车，选择最佳车辆:`, bestCar);
  }
  
  // 根据步骤类型判断是否完成
  switch (step.detectType) {
    case "face_only":
      isStepComplete = hasValidFace;
      if (hasValidFace) {
        voiceMessage = faceResult.result.face_num > 1 ? 
          "检测到多个人脸，已选择最清晰的面部" : "面部识别成功";
      } else {
        voiceMessage = "请调整角度，让您的面部更加清晰，避免其他人干扰";
      }
      break;
    case "car_only":
      isStepComplete = hasValidCar;
      if (hasValidCar) {
        voiceMessage = carResult.vehicle_info.length > 1 ? 
          "检测到多辆车，已选择最主要的车辆" : "车辆识别成功";
      } else {
        voiceMessage = "请调整位置，确保您的车辆最大最清晰";
      }
      break;
    case "landmark":
      // 开发模式：总是成功，生产模式可以接入地标识别API
      isStepComplete = devMode.value ? true : true; // 暂时都成功
      voiceMessage = "环境拍摄完成";
      break;
    case "face_and_car":
      isStepComplete = hasValidFace && hasValidCar;
      if (isStepComplete) {
        const faceCount = faceResult?.result?.face_num || 0;
        const carCount = carResult?.vehicle_info?.length || 0;
        voiceMessage = `合影成功！检测到${faceCount}个人脸和${carCount}辆车，已选择最佳组合`;
      } else {
        voiceMessage = !hasValidFace ? 
          "请确保您的面部最大最清晰" : "请确保您的车辆在画面中且最显眼";
      }
      break;
  }
  
  console.log(`第${currentStep.value + 1}步检测:`, isStepComplete ? "✅ 完成" : "❌ 未完成");
  
  if (isStepComplete) {
    // 保存当前步骤/子步骤的照片
    const photoData = {
      dataUrl: dataUrl,
      stepIndex: currentStep.value,
      stepTitle: step.title,
      timestamp: new Date().toISOString(),
      faceResult: faceResult,
      carResult: carResult,
      bestFace: bestFace,
      bestCar: bestCar
    };
    
    if (step.subSteps.length > 0) {
      // 有子步骤的情况
      photoData.subStepIndex = currentSubStep.value;
      photoData.subStepTitle = step.subSteps[currentSubStep.value].title;
      photoData.angle = step.subSteps[currentSubStep.value].angle;
      
      capturedPhotos.value.push(photoData);
      
      speak(`${voiceMessage}，${step.subSteps[currentSubStep.value].title}完成`);
      
      // 检查是否还有更多子步骤
      if (currentSubStep.value < step.subSteps.length - 1) {
        // 还有子步骤，继续下一个角度
        currentSubStep.value++;
        statusMsg.value = `第${currentStep.value + 1}步-角度${currentSubStep.value + 1}：${step.subSteps[currentSubStep.value].title}`;
        
        setTimeout(() => {
          speak(step.subSteps[currentSubStep.value].voicePrompt);
        }, 1500);
      } else {
        // 当前步骤的所有子步骤完成
        const completedCount = getCompletedSubSteps(currentStep.value);
        statusMsg.value = `第${currentStep.value + 1}步完成：${step.title} ✅ (${completedCount}个角度)`;
        speak(`第${currentStep.value + 1}步完成，共拍摄${completedCount}个角度`);
        
        // 移动到下一步
        currentStep.value++;
        currentSubStep.value = 0;
        stopCamera();
        
        if (currentStep.value < captureSteps.length) {
          setTimeout(() => {
            speak(`请准备第${currentStep.value + 1}步：${captureSteps[currentStep.value].title}`);
          }, 2000);
        } else {
          speak("所有步骤完成！身份验证成功，可以生成审核包了");
        }
      }
    } else {
      // 没有子步骤的情况
      photoData.subStepIndex = -1; // 标记为无子步骤
      capturedPhotos.value.push(photoData);
      
      statusMsg.value = `第${currentStep.value + 1}步完成：${step.title} ✅`;
      speak(`${voiceMessage}，第${currentStep.value + 1}步完成`);
      
      // 移动到下一步
      currentStep.value++;
      stopCamera();
      
      if (currentStep.value < captureSteps.length) {
        setTimeout(() => {
          speak(`请准备第${currentStep.value + 1}步：${captureSteps[currentStep.value].title}`);
        }, 2000);
      } else {
        speak("所有步骤完成！身份验证成功，可以生成审核包了");
      }
    }
  } else {
    const step = captureSteps[currentStep.value];
    if (step.subSteps.length > 0) {
      statusMsg.value = `第${currentStep.value + 1}步-角度${currentSubStep.value + 1}：${voiceMessage}`;
    } else {
      statusMsg.value = `第${currentStep.value + 1}步进行中：${voiceMessage}`;
    }
    speak(voiceMessage);
  }
}

/** 百度人脸检测 API */
async function callFaceDetect(imageBase64) {
  if (devMode.value) {
    // 开发模式：使用mock数据
    console.log("🧪 使用Mock数据 - 人脸检测");
    await new Promise(resolve => setTimeout(resolve, MOCK_CONFIG.delay));
    return mockFaceDetection(imageBase64);
  } else {
    // 生产模式：调用真实API
    console.log("🌐 调用真实API - 人脸检测");
    const res = await fetch(`${PROXY_SERVER}/api/face-detect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image: imageBase64,
        image_type: "BASE64",
        face_field: "quality,eye_status",
      }),
    });
    return await res.json();
  }
}

/** 百度车辆检测 API */
async function callCarDetect(imageBase64) {
  if (devMode.value) {
    // 开发模式：使用mock数据
    console.log("🧪 使用Mock数据 - 车辆检测");
    await new Promise(resolve => setTimeout(resolve, MOCK_CONFIG.delay));
    return mockCarDetection(imageBase64);
  } else {
    // 生产模式：调用真实API
    console.log("🌐 调用真实API - 车辆检测");
    const res = await fetch(`${PROXY_SERVER}/api/car-detect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image: imageBase64,
      }),
    });
    return await res.json();
  }
}

/** 生成审核包 */
function generateAuditPackage() {
  const auditPackage = {
    driverId: "DRIVER_" + Date.now(),
    timestamp: new Date().toISOString(),
    location: "待获取GPS位置", // 可以集成GPS
    photos: capturedPhotos.value.map((photo, index) => ({
      step: index + 1,
      title: photo.stepTitle,
      image: photo.dataUrl,
      timestamp: photo.timestamp,
      aiResults: {
        faceDetection: photo.faceResult,
        carDetection: photo.carResult
      }
    })),
    verification: {
      faceDetected: capturedPhotos.value.some(p => p.faceResult?.result?.face_num > 0),
      carDetected: capturedPhotos.value.some(p => p.carResult?.vehicle_info?.length > 0),
      allStepsComplete: capturedPhotos.value.length === 4
    }
  };
  
  console.log("审核包生成:", auditPackage);
  
  // 下载审核包（JSON格式）
  const blob = new Blob([JSON.stringify(auditPackage, null, 2)], 
    { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `driver_verification_${auditPackage.driverId}.json`;
  a.click();
  URL.revokeObjectURL(url);
  
  speak("审核包已生成并下载，请提交给审核人员");
}
</script>

<style>
/* 移动端优先设计 */
* {
  box-sizing: border-box;
}

.app {
  padding: 10px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  max-width: 100%;
  margin: 0 auto;
}

h2 {
  text-align: center;
  color: #333;
  font-size: 20px;
  margin-bottom: 10px;
}

.mode-indicator {
  text-align: center;
  font-size: 12px;
  color: #6c757d;
  background: #f8f9fa;
  padding: 5px 10px;
  border-radius: 15px;
  margin: 0 auto 20px;
  display: inline-block;
  border: 1px solid #dee2e6;
}

.dev-notice {
  background: #fff3cd;
  border: 1px solid #ffeaa7;
  border-radius: 8px;
  padding: 10px;
  margin: 10px 0;
  text-align: center;
  font-size: 12px;
  color: #856404;
}

/* 摄像头容器 */
.camera-container {
  width: 100%;
  max-width: 400px;
  margin: 0 auto 20px;
  position: relative;
}

.camera-video {
  width: 100%;
  height: auto;
  border: 2px solid #333;
  border-radius: 12px;
  background: #000;
}

.camera-canvas {
  width: 100%;
  height: auto;
}

/* 按钮样式 */
.control-buttons {
  text-align: center;
  margin: 20px 0;
}

.primary-button {
  width: 100%;
  max-width: 300px;
  padding: 15px 20px;
  font-size: 18px;
  font-weight: bold;
  background: #007bff;
  color: white;
  border: none;
  border-radius: 12px;
  margin-bottom: 15px;
  touch-action: manipulation;
}

.primary-button:active {
  background: #0056b3;
  transform: scale(0.98);
}

.secondary-buttons {
  display: flex;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
}

.secondary-button {
  padding: 12px 16px;
  font-size: 14px;
  background: #6c757d;
  color: white;
  border: none;
  border-radius: 8px;
  touch-action: manipulation;
  min-width: 80px;
}

.secondary-button:active {
  background: #545b62;
  transform: scale(0.98);
}

.voice-button {
  padding: 12px 16px;
  font-size: 18px;
  background: #6c757d;
  color: white;
  border: none;
  border-radius: 8px;
  touch-action: manipulation;
  min-width: 50px;
}

.voice-button.active {
  background: #28a745;
}

.voice-button:active {
  transform: scale(0.98);
}

.camera-switch-button {
  padding: 12px 16px;
  font-size: 12px;
  background: #17a2b8;
  color: white;
  border: none;
  border-radius: 8px;
  touch-action: manipulation;
  min-width: 80px;
}

.camera-switch-button:active {
  background: #138496;
  transform: scale(0.98);
}

.dev-mode-button {
  padding: 12px 16px;
  font-size: 12px;
  background: #6f42c1;
  color: white;
  border: none;
  border-radius: 8px;
  touch-action: manipulation;
  min-width: 70px;
}

.dev-mode-button.active {
  background: #fd7e14;
}

.dev-mode-button:active {
  transform: scale(0.98);
}

/* 步骤进度样式 - 移动端优化 */
.steps-progress {
  display: flex;
  justify-content: space-between;
  margin: 15px 0;
  gap: 5px;
  overflow-x: auto;
  padding: 0 5px;
}

.step {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 4px;
  border-radius: 8px;
  background: #f8f9fa;
  min-width: 70px;
  flex: 1;
  border: 2px solid #dee2e6;
}

.step.active {
  background: #e3f2fd;
  border-color: #2196f3;
}

.step.completed {
  background: #e8f5e8;
  border-color: #4caf50;
}

.step-number {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #6c757d;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  font-size: 12px;
  margin-bottom: 4px;
}

.step.active .step-number {
  background: #2196f3;
}

.step.completed .step-number {
  background: #4caf50;
}

.step-title {
  font-size: 10px;
  text-align: center;
  color: #495057;
  line-height: 1.2;
  margin-top: 2px;
}

/* 当前指令样式 - 移动端优化 */
.current-instruction {
  background: #fff3cd;
  border: 1px solid #ffeaa7;
  border-radius: 12px;
  padding: 15px;
  margin: 15px 0;
  text-align: center;
}

.current-instruction h3 {
  margin: 0 0 8px 0;
  font-size: 16px;
  color: #856404;
}

.current-instruction p {
  margin: 0;
  font-size: 14px;
  color: #856404;
}

/* 子步骤进度样式 */
.substeps-progress {
  margin: 15px 0;
  text-align: center;
}

.substep-title {
  font-size: 14px;
  color: #495057;
  margin-bottom: 10px;
  font-weight: bold;
}

.substep-dots {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 10px;
}

.dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #dee2e6;
  border: 2px solid #adb5bd;
  transition: all 0.3s ease;
}

.dot.active {
  background: #007bff;
  border-color: #0056b3;
  transform: scale(1.2);
}

.dot.completed {
  background: #28a745;
  border-color: #1e7e34;
}

.substep-stats {
  font-size: 12px;
  color: #6c757d;
  margin-top: 8px;
}

/* 状态信息 */
p {
  text-align: center;
  font-size: 16px;
  margin: 15px 0;
  padding: 10px;
  background: #f8f9fa;
  border-radius: 8px;
  color: #495057;
}

/* 照片网格样式 - 移动端优化 */
.captured-photos {
  margin: 20px 0;
}

.captured-photos h3 {
  text-align: center;
  margin-bottom: 15px;
  font-size: 16px;
}

.photo-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-top: 15px;
}

.photo-item {
  text-align: center;
  border: 1px solid #dee2e6;
  border-radius: 8px;
  padding: 8px;
  background: #f8f9fa;
}

.photo-thumbnail {
  width: 100%;
  height: auto;
  max-width: 150px;
  border-radius: 4px;
  margin-bottom: 5px;
}

.photo-item p {
  margin: 0;
  font-size: 12px;
  background: none;
  padding: 0;
}

.photo-angle {
  display: inline-block;
  background: #007bff;
  color: white;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 10px;
  margin-top: 4px;
}

.step-photos {
  margin-bottom: 20px;
  border: 1px solid #dee2e6;
  border-radius: 8px;
  padding: 15px;
  background: #f8f9fa;
}

.step-photos h4 {
  margin: 0 0 10px 0;
  color: #495057;
  font-size: 14px;
  text-align: center;
}

/* 完成状态样式 - 移动端优化 */
.completion {
  background: #d4edda;
  border: 1px solid #c3e6cb;
  border-radius: 12px;
  padding: 20px;
  text-align: center;
  margin: 20px 0;
}

.completion h3 {
  margin: 0 0 15px 0;
  color: #155724;
}

.completion button {
  width: 100%;
  max-width: 250px;
  padding: 15px 20px;
  font-size: 16px;
  font-weight: bold;
  background: #28a745;
  color: white;
  border: none;
  border-radius: 12px;
  touch-action: manipulation;
}

.completion button:active {
  background: #1e7e34;
  transform: scale(0.98);
}

/* 移动端适配 */
@media (max-width: 480px) {
  .app {
    padding: 5px;
  }
  
  h2 {
    font-size: 18px;
  }
  
  .step {
    min-width: 60px;
    padding: 6px 2px;
  }
  
  .step-number {
    width: 20px;
    height: 20px;
    font-size: 10px;
  }
  
  .step-title {
    font-size: 9px;
  }
  
  .current-instruction {
    padding: 12px;
  }
  
  .current-instruction h3 {
    font-size: 14px;
  }
  
  .current-instruction p {
    font-size: 12px;
  }
  
  .photo-grid {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  
  .secondary-buttons {
    gap: 8px;
  }
  
  .secondary-button, .voice-button {
    padding: 10px 12px;
    font-size: 12px;
    min-width: 60px;
  }
}
</style>
