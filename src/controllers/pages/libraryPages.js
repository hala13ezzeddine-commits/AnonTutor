const libraryService = require('../../services/libraryService');
const { validateMaterialUpload, readPositiveInt } = require('../../validators/libraryValidators');
const { isUserError } = require('../../utils/formUtils');
const { deleteFiles } = require('../../utils/fileUtils');

// GET /library?university_id=..&course_id=..  → browse, upload, my uploads, on one page.
async function show(req, res) {
  const universityId = readPositiveInt(req.query.university_id);
  const courseId = readPositiveInt(req.query.course_id);

  const [universities, allCourses] = await Promise.all([
    libraryService.listUniversities(),
    libraryService.listCourses(null),
  ]);

  const selectedCourse = allCourses.find((c) => String(c.course_id) === String(courseId)) || null;
  const selectedUniversityId = universityId || (selectedCourse && Number(selectedCourse.university_id)) || null;
  const coursesOfUniversity = allCourses.filter((c) => String(c.university_id) === String(selectedUniversityId));

  const isStudent = req.user.role === 'student';
  const [materials, myUploads] = await Promise.all([
    selectedCourse ? libraryService.listApprovedMaterials(selectedCourse.course_id) : null,
    isStudent ? libraryService.listMyMaterials(req.user.user_id) : [],
  ]);

  res.render('library/index', {
    title: 'Study library',
    universities,
    allCourses,
    coursesOfUniversity,
    selectedUniversityId,
    selectedCourse,
    materials,
    myUploads,
    isStudent,
  });
}

// POST /library/materials (multipart). multer already saved the file, so on ANY failure we delete it.
async function upload(req, res) {
  const errors = validateMaterialUpload(req);
  if (errors.length > 0) {
    if (req.file) await deleteFiles([req.file.path]);
    req.flash('error', errors[0].message);
    return res.redirect('/library');
  }

  try {
    await libraryService.submitMaterial(req.user, {
      courseId: readPositiveInt(req.body.course_id),
      title: req.body.title,
      description: req.body.description,
      file: {
        path: req.file.path,
        originalName: req.file.originalname,
        storageKey: req.file.filename,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
      },
    });
    req.flash('success', 'Uploaded! It will appear in the library once a moderator approves it.');
  } catch (err) {
    await deleteFiles([req.file.path]);
    if (!isUserError(err)) throw err;
    req.flash('error', err.message);
  }
  res.redirect('/library');
}

module.exports = { show, upload };
