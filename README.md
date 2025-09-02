# 司机拍照智能采集 Demo

这个项目演示了如何使用百度AI API进行人脸检测和车辆检测的智能采集系统。

## CORS 问题解决方案

由于浏览器的同源策略限制，直接从前端调用百度API会遇到CORS错误。本项目通过创建一个Node.js代理服务器来解决这个问题。

## 项目结构

- `src/App.vue` - Vue前端应用
- `server.js` - Node.js代理服务器
- `package.json` - 项目依赖和脚本

## 安装和运行

1. 安装依赖：
```bash
npm install
```

2. 启动应用（同时启动前端和后端）：
```bash
npm start
```

这个命令会同时启动：
- 代理服务器在 http://localhost:3001
- Vue开发服务器在 http://localhost:5173

## 单独运行

如果需要单独运行各个服务：

```bash
# 只启动代理服务器
npm run server

# 只启动前端开发服务器
npm run dev
```

## 工作原理

1. **前端** (Vue.js) 运行在 http://localhost:5173
2. **代理服务器** (Node.js + Express) 运行在 http://localhost:3001
3. 前端不再直接调用百度API，而是调用本地代理服务器
4. 代理服务器转发请求到百度API，避免了CORS问题

## API端点

代理服务器提供以下端点：

- `POST /api/face-detect` - 人脸检测
- `POST /api/car-detect` - 车辆检测
- `GET /health` - 健康检查

## 注意事项

- 确保两个服务都在运行
- 如果遇到端口冲突，可以修改 `server.js` 中的 `PORT` 变量
- 生产环境中应该将API密钥移到环境变量中