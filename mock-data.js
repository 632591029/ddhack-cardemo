// Mock数据服务 - 模拟百度AI API响应
// 用于开发阶段，避免浪费API调用次数

/**
 * 模拟人脸检测API响应
 * @param {string} imageBase64 - base64图片数据
 * @returns {Object} 模拟的API响应
 */
export function mockFaceDetection(imageBase64) {
  // 模拟复杂环境：可能检测到多个人脸
  const faceCount = Math.random() > 0.7 ? 2 : 1; // 30%概率检测到多个人脸
  const faces = [];
  
  for (let i = 0; i < faceCount; i++) {
    const isMainFace = i === 0; // 第一个是主要人脸（司机）
    faces.push({
      "face_token": "mock_face_token_" + Date.now() + "_" + i,
      "location": {
        "left": isMainFace ? 150 : 50 + Math.random() * 300, // 主要人脸在中心
        "top": isMainFace ? 100 : 50 + Math.random() * 200,
        "width": isMainFace ? 200 : 80 + Math.random() * 120, // 主要人脸更大
        "height": isMainFace ? 250 : 100 + Math.random() * 150,
        "rotation": Math.random() * 10 - 5
      },
      "face_probability": isMainFace ? 
        (0.90 + Math.random() * 0.09) : // 主要人脸高置信度
        (0.60 + Math.random() * 0.30),  // 其他人脸可能较低
      "angle": {
        "yaw": -10 + Math.random() * 20,
        "pitch": -5 + Math.random() * 10,
        "roll": -5 + Math.random() * 10
      },
      "quality": {
        "occlusion": {
          "left_eye": Math.random() * 0.3,
          "right_eye": Math.random() * 0.3,
          "nose": Math.random() * 0.2,
          "mouth": Math.random() * 0.3,
          "left_cheek": Math.random() * 0.4,
          "right_cheek": Math.random() * 0.4,
          "chin": Math.random() * 0.3
        },
        "blur": Math.random() * 0.5,
        "illumination": 60 + Math.random() * 40,
        "completeness": 0.8 + Math.random() * 0.2
      },
      "eye_status": {
        "left_eye": 0.8 + Math.random() * 0.2,
        "right_eye": 0.8 + Math.random() * 0.2
      }
    });
  }
  
  return {
    "error_code": 0,
    "error_msg": "SUCCESS",
    "log_id": Math.floor(Math.random() * 1000000000),
    "timestamp": Math.floor(Date.now() / 1000),
    "cached": 0,
    "result": {
      "face_num": faceCount,
      "face_list": faces
    }
  };
}

/**
 * 模拟车辆检测API响应
 * @param {string} imageBase64 - base64图片数据
 * @returns {Object} 模拟的API响应
 */
export function mockCarDetection(imageBase64) {
  // 模拟复杂环境：可能检测到多辆车
  const carCount = Math.random() > 0.6 ? 2 : 1; // 40%概率检测到多辆车
  const vehicles = [];
  
  // 添加主要车辆（司机的车）
  vehicles.push({
    "type": "car",
    "location": {
      "top": 50 + Math.floor(Math.random() * 30),
      "left": 100 + Math.floor(Math.random() * 50),
      "height": 200 + Math.floor(Math.random() * 80), // 主要车辆较大
      "width": 300 + Math.floor(Math.random() * 100)
    },
    "probability": 0.80 + Math.random() * 0.19 // 0.80-0.99 确保通过检测
  });
  
  // 可能添加其他车辆（背景车辆）
  if (carCount > 1) {
    const otherVehicleTypes = ['car', 'bus', 'truck'];
    const otherType = otherVehicleTypes[Math.floor(Math.random() * otherVehicleTypes.length)];
    
    vehicles.push({
      "type": otherType,
      "location": {
        "top": Math.floor(Math.random() * 100),
        "left": Math.floor(Math.random() * 200),
        "height": 80 + Math.floor(Math.random() * 120), // 背景车辆较小
        "width": 150 + Math.floor(Math.random() * 150)
      },
      "probability": 0.40 + Math.random() * 0.50 // 背景车辆置信度较低
    });
  }
  
  // 统计车辆数量
  const vehicleNum = {
    "car": vehicles.filter(v => v.type === 'car').length,
    "tricycle": vehicles.filter(v => v.type === 'tricycle').length,
    "motorbike": vehicles.filter(v => v.type === 'motorbike').length,
    "bus": vehicles.filter(v => v.type === 'bus').length,
    "truck": vehicles.filter(v => v.type === 'truck').length,
    "carplate": vehicles.filter(v => v.type === 'car').length // 假设车牌数等于小汽车数
  };
  
  return {
    "vehicle_num": vehicleNum,
    "vehicle_info": vehicles,
    "log_id": Math.floor(Math.random() * 1000000000000000000)
  };
}

/**
 * 模拟地标识别API响应（预留）
 * @param {string} imageBase64 - base64图片数据
 * @returns {Object} 模拟的API响应
 */
export function mockLandmarkDetection(imageBase64) {
  const landmarks = [
    { name: "天安门", probability: 0.95 },
    { name: "东方明珠", probability: 0.88 },
    { name: "广州塔", probability: 0.92 },
    { name: "深圳平安大厦", probability: 0.78 },
    { name: "杭州西湖", probability: 0.85 }
  ];
  
  if (Math.random() > 0.5) {
    const landmark = landmarks[Math.floor(Math.random() * landmarks.length)];
    return {
      "log_id": Math.floor(Math.random() * 1000000000),
      "result_num": 1,
      "result": [
        {
          "keyword": landmark.name,
          "root": "地标建筑",
          "score": landmark.probability
        }
      ]
    };
  } else {
    return {
      "log_id": Math.floor(Math.random() * 1000000000),
      "result_num": 0,
      "result": []
    };
  }
}

// 开发模式配置
export const MOCK_CONFIG = {
  enabled: true, // 是否启用mock模式
  delay: 800, // 模拟API延迟（毫秒），让体验更真实
  alwaysSuccess: true, // 开发模式总是成功
  faceDetectionSuccessRate: 1.0, // 100%成功率
  carDetectionSuccessRate: 1.0, // 100%成功率
};
