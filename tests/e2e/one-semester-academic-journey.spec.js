const { test, expect } = require('@playwright/test');
const { postWithCsrf } = require('./csrf');
const fs = require('node:fs/promises');
const path = require('node:path');

async function serveStaticApp(page, handleApi) {
  const staticRoot = path.resolve(__dirname, '../../src/main/resources/static');

  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      const result = await handleApi(route, url);
      await route.fulfill({
        status: result?.status || 200,
        contentType: 'application/json',
        body: JSON.stringify(result?.payload || []),
      });
      return;
    }

    const relativePath = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const filePath = path.resolve(staticRoot, relativePath);
    if (path.relative(staticRoot, filePath).startsWith('..') || path.isAbsolute(path.relative(staticRoot, filePath))) {
      await route.abort();
      return;
    }

    try {
      const body = await fs.readFile(filePath);
      const contentType = path.extname(filePath) === '.css' ? 'text/css'
        : path.extname(filePath) === '.js' ? 'text/javascript'
          : path.extname(filePath) === '.html' ? 'text/html'
            : 'application/octet-stream';
      await route.fulfill({ status: 200, contentType, body });
    } catch (error) {
      await route.fulfill({ status: 404, body: '' });
    }
  });
}

test('Makerere gateway exposes the three audience choices', async ({ page }) => {
  await serveStaticApp(page, async () => ({ payload: {} }));
  await page.goto('/home.html');

  await expect(page.getByRole('link', { name: /Student Sign in/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Employee Staff/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Guest Programmes/ })).toBeVisible();
  await expect(page.locator('.gateway-footer')).toContainText('Makerere Institute of Technology');
});

test('one-semester administrator setup exposes academic, grade, and report operations', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const loginResponse = await postWithCsrf(page, '/api/auth/login', {
    data: { username: 'admin', password: 'admin123' },
  });
  expect(loginResponse.ok()).toBeTruthy();
  await page.addInitScript(() => {
    localStorage.setItem('mitRole', 'ADMIN');
    localStorage.setItem('mitUsername', 'admin');
  });
  await serveStaticApp(page, async (_route, url) => {
    if (url.pathname === '/api/auth/authorities') return { payload: ['ADMIN', 'ACADEMIC_REGISTRAR'] };
    if (url.pathname === '/api/auth/role-assignments') return { payload: [] };
    if (url.pathname === '/api/v1/health') return { payload: { status: 'ok' } };
    return { payload: [] };
  });

  await page.goto('/admin-dashboard.html');
  await expect(page.locator('#academicModule')).toContainText('Academic Year');
  await expect(page.locator('#timetableAcademicTermId')).toBeAttached();
  await expect(page.locator('#courseSectionForm')).toBeAttached();
  await expect(page.locator('#examForm')).toBeAttached();
  await expect(page.locator('#gradesModule')).toContainText('Grade Management');
  await expect(page.locator('#reportsModule')).toContainText('Student Academic Report');
});

test('one-semester teacher journey exposes attendance, grades, materials, and assignments', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    localStorage.setItem('mitRole', 'TEACHER');
    localStorage.setItem('mitUsername', 'teacher');
  });
  await serveStaticApp(page, async (_route, url) => {
    if (url.pathname === '/api/teacher/dashboard') {
      return { payload: {
        assignedCourseCount: 3,
        enrolledStudentCount: 45,
        pendingGradeCount: 2,
        upcomingAssignmentCount: 4,
        pendingAttendanceCount: 1,
      } };
    }
    if (url.pathname === '/api/teacher/me') return { payload: { fullName: 'Semester Teacher' } };
    if (url.pathname === '/api/teacher/courses') return { payload: [] };
    return { payload: [] };
  });

  await page.goto('/teacher-dashboard.html');
  await expect(page.locator('#teacher-attendance')).toContainText('Approve Class Attendance');
  await expect(page.locator('#teacher-grades')).toContainText('Record Assessment Marks');
  await expect(page.locator('#teacher-materials')).toContainText('Publish Course Material');
  await expect(page.locator('#teacherMaterialList')).toBeAttached();
});

test('one-semester student journey exposes registration, timetable, grades, exams, and reports', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    localStorage.setItem('mitRole', 'STUDENT');
    localStorage.setItem('mitUsername', 'student');
  });
  await serveStaticApp(page, async (_route, url) => {
    if (url.pathname === '/api/student/profile') {
      return { payload: { id: 7, fullName: 'Semester Student', cgpa: 4.25 } };
    }
    if (url.pathname === '/api/student/grade-status') {
      return { payload: [{ courseCode: 'CSC201', courseName: 'Data Structures', status: 'APPROVED' }] };
    }
    if (url.pathname === '/api/student/grades') {
      return { payload: [] };
    }
    if (url.pathname === '/api/student/registrations/mine') {
      return { payload: [{ id: 1, courseCode: 'CSC201', courseName: 'Data Structures', status: 'REGISTERED' }] };
    }
    if (url.pathname === '/api/reports/academic/7/status') {
      return { payload: { published: false, approved: false, publicationStatus: 'PENDING' } };
    }
    return { payload: [] };
  });

  await page.goto('/academics.html');
  await expect(page.locator('#registrationPanelTitle')).toContainText('Course Registration');
  await expect(page.locator('#timetableTab')).toBeAttached();
  await expect(page.locator('#gradesTab')).toBeAttached();
  await expect(page.locator('#examsTab')).toBeAttached();
  await expect(page.locator('#academic-recordsTab')).toContainText('Official Transcript');
  await expect(page.locator('#downloadTranscript')).toBeDisabled();
  await expect(page.locator('#gradePublicationStatus')).toContainText('PENDING ADMIN APPROVAL');
});
