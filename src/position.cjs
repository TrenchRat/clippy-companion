function bubblePosition(pet, area, width = 320, height = 280) {
  const x = Math.max(area.x, Math.min(pet.x + pet.width - width, area.x + area.width - width));
  const above = pet.y - height + 12;
  const y = above >= area.y ? above : Math.min(pet.y + pet.height - 12, area.y + area.height - height);
  return { x: Math.round(x), y: Math.round(Math.max(area.y, y)) };
}
module.exports = { bubblePosition };
