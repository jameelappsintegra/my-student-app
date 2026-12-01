import Layout from "../components/layout/layout";
import AdminDashboard from "../components/home/AdminDashboard";
import TeacherHome from "../components/home/TeacherHome";
import ParentHome from "../components/home/ParentHome";
import StudentHome from "../components/home/StudentHome";
import LibrarianHome from "../components/home/LibrarianHome";
import GettingStarted from "../components/home/GettingStarted";
import WelcomeHero from "../components/home/WelcomeHero";
import { useAuth } from "../context/auth";
import useAppearance from "../hooks/useAppearance";

// Each role lands on its own home screen.
export default function Home() {
  const { user, can } = useAuth();
  // "classic" or "welcome", as set by the super admin (or the person, if
  // their role may choose).
  const theme = useAppearance()?.theme || "classic";
  return (
    <Layout title="Home">
      {theme === "welcome" ? <WelcomeHero /> : <GettingStarted />}
      {can("dashboard.view") ? <AdminDashboard variant={theme} /> : user?.role === "teacher" ? <TeacherHome /> : user?.role === "student" ? <StudentHome /> : user?.role === "librarian" ? <LibrarianHome /> : <ParentHome />}
    </Layout>
  );
}
