// 场景注册表：新增场景只需新建一个模块并加到这里，参数面板自动生成
const aquarium = require('./aquarium');
const christmas = require('./christmas');

const scenes = [aquarium, christmas];

function getScene(id) {
  for (let i = 0; i < scenes.length; i++) {
    if (scenes[i].id === id) return scenes[i];
  }
  return scenes[0];
}

function listScenes() {
  return scenes.map(function (s) {
    return { id: s.id, name: s.name, shortName: s.shortName || s.name };
  });
}

module.exports = { scenes, getScene, listScenes };
