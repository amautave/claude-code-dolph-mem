'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

// Nearest folder at or above `start` holding .git (a file in worktrees). Stops short of the home
// folder: a dotfiles repo there must not swallow a project that has no git of its own.
function gitRoot(start) {
  for (let dir = start; dir !== os.homedir() && dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
  }
}

function projectRoot(input) {
  if (process.env.CLAUDE_PROJECT_DIR) return process.env.CLAUDE_PROJECT_DIR;
  const cwd = (input && input.cwd) || process.cwd();
  return gitRoot(cwd) || cwd;
}

module.exports = { projectRoot };
