const assignmentService = require('../services/assignmentService');

async function offer(req, res) {
  const assignment = await assignmentService.offerToTutor(
    req.user,
    Number(req.params.id),
    req.body.tutor_id
  );
  res.status(201).json({ data: assignment });
}

async function listMine(req, res) {
  const assignments = await assignmentService.listMyAssignments(req.user);
  res.json({ data: assignments });
}

async function getOne(req, res) {
  const assignment = await assignmentService.getAssignment(req.user, Number(req.params.id));
  res.json({ data: assignment });
}

async function changeStatus(req, res) {
  const assignment = await assignmentService.changeStatus(
    req.user,
    Number(req.params.id),
    req.body.status
  );
  res.json({ data: assignment });
}

module.exports = { offer, listMine, getOne, changeStatus };