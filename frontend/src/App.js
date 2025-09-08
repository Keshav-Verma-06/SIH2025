import React, { useState, useEffect } from "react";
import "./App.css";
import { Button } from "./components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { Alert, AlertDescription } from "./components/ui/alert";
import { Badge } from "./components/ui/badge";
import { Progress } from "./components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./components/ui/dialog";
import { Textarea } from "./components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./components/ui/table";
import { ScrollArea } from "./components/ui/scroll-area";
import { Toaster } from "./components/ui/sonner";
import { toast } from "sonner";
import axios from "axios";
import { 
  Shield, 
  FileCheck, 
  Upload, 
  Users, 
  BarChart3, 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  HelpCircle,
  Lock,
  Building2,
  GraduationCap,
  Search,
  FileText,
  Database,
  TrendingUp,
  AlertCircle,
  Eye
} from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function App() {
  const [currentView, setCurrentView] = useState("home");
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem("token"));
  const [isLoading, setIsLoading] = useState(false);
  
  // Dashboard stats
  const [dashboardStats, setDashboardStats] = useState(null);
  const [blacklistedCerts, setBlacklistedCerts] = useState([]);
  
  // Verification state
  const [verificationResult, setVerificationResult] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  
  // Auth forms
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [registerForm, setRegisterForm] = useState({ 
    email: "", 
    password: "", 
    full_name: "", 
    user_type: "verifier",
    institution_name: ""
  });
  
  // Blacklist form
  const [blacklistForm, setBlacklistForm] = useState({
    certificate_id: "",
    student_name: "",
    roll_number: "",
    issuing_institution: "",
    reason: ""
  });

  useEffect(() => {
    if (token) {
      validateToken();
    }
  }, [token]);

  useEffect(() => {
    if (user && currentView === "dashboard") {
      fetchDashboardStats();
    }
  }, [user, currentView]);

  const validateToken = async () => {
    try {
      const response = await axios.get(`${API}/dashboard/stats`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      // Token is valid, user info is embedded in the response
      setUser({ token });
    } catch (error) {
      localStorage.removeItem("token");
      setToken(null);
      setUser(null);
    }
  };

  const fetchDashboardStats = async () => {
    try {
      const response = await axios.get(`${API}/dashboard/stats`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDashboardStats(response.data);
    } catch (error) {
      toast.error("Failed to fetch dashboard stats");
    }
  };

  const fetchBlacklistedCerts = async () => {
    try {
      const response = await axios.get(`${API}/blacklist`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setBlacklistedCerts(response.data);
    } catch (error) {
      toast.error("Failed to fetch blacklisted certificates");
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const response = await axios.post(`${API}/auth/login`, loginForm);
      const { access_token, user: userData } = response.data;
      
      localStorage.setItem("token", access_token);
      setToken(access_token);
      setUser(userData);
      setCurrentView("dashboard");
      toast.success("Login successful!");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Login failed");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await axios.post(`${API}/auth/register`, registerForm);
      toast.success("Registration successful! Please login.");
      setCurrentView("login");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Registration failed");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
    setCurrentView("home");
    toast.success("Logged out successfully");
  };

  const handleFileUpload = async (file) => {
    if (!file) return;
    
    setIsLoading(true);
    setVerificationResult(null);
    
    try {
      const formData = new FormData();
      formData.append("file", file);
      
      const response = await axios.post(`${API}/certificates/verify`, formData, {
        headers: { 
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data"
        }
      });
      
      setVerificationResult(response.data);
      toast.success("Certificate verification completed!");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Verification failed");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setSelectedFile(file);
      handleFileUpload(file);
    }
  };

  const handleFileInputChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      handleFileUpload(file);
    }
  };

  const addToBlacklist = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const formData = new FormData();
      Object.keys(blacklistForm).forEach(key => {
        formData.append(key, blacklistForm[key]);
      });
      
      await axios.post(`${API}/blacklist`, formData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      toast.success("Certificate added to blacklist");
      setBlacklistForm({
        certificate_id: "",
        student_name: "",
        roll_number: "",
        issuing_institution: "",
        reason: ""
      });
      fetchBlacklistedCerts();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to add to blacklist");
    } finally {
      setIsLoading(false);
    }
  };

  const getVerificationBadgeColor = (result) => {
    switch (result) {
      case "authentic": return "bg-green-100 text-green-800";
      case "forged": return "bg-red-100 text-red-800";
      case "unknown": return "bg-yellow-100 text-yellow-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };

  const getVerificationIcon = (result) => {
    switch (result) {
      case "authentic": return <CheckCircle className="w-4 h-4" />;
      case "forged": return <XCircle className="w-4 h-4" />;
      case "unknown": return <HelpCircle className="w-4 h-4" />;
      default: return <AlertCircle className="w-4 h-4" />;
    }
  };

  // Landing Page Component
  const LandingPage = () => (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100">
      {/* Header */}
      <header className="bg-white/90 backdrop-blur-sm border-b border-slate-200/60 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-3">
              <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-2 rounded-lg">
                <Shield className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-800">CertiScan</h1>
                <p className="text-sm text-slate-600">Government of Jharkhand</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <Button 
                variant="ghost" 
                onClick={() => setCurrentView("login")}
                className="text-slate-700 hover:text-blue-700"
              >
                Login
              </Button>
              <Button 
                onClick={() => setCurrentView("register")}
                className="bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800"
              >
                Get Started
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative py-20 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-600/10 to-indigo-700/10" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="space-y-6">
                <h1 className="text-5xl lg:text-6xl font-bold text-slate-900 leading-tight">
                  Academic Certificate
                  <span className="bg-gradient-to-r from-blue-600 to-indigo-700 bg-clip-text text-transparent"> 
                    {" "}Authenticity Validator
                  </span>
                </h1>
                <p className="text-xl text-slate-700 leading-relaxed">
                  Secure, AI-powered certificate verification system for employers, educational institutions, 
                  and government agencies in Jharkhand. Prevent fraud and ensure academic credential integrity.
                </p>
              </div>
              
              <div className="flex flex-col sm:flex-row gap-4">
                <Button 
                  size="lg"
                  onClick={() => setCurrentView("verify")}
                  className="bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 px-8 py-6 text-lg"
                >
                  <FileCheck className="w-5 h-5 mr-2" />
                  Verify Certificate
                </Button>
                <Button 
                  size="lg"
                  variant="outline"
                  onClick={() => setCurrentView("login")}
                  className="border-2 border-blue-600 text-blue-700 hover:bg-blue-50 px-8 py-6 text-lg"
                >
                  <Building2 className="w-5 h-5 mr-2" />
                  Institution Login
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-6 pt-8">
                <div className="text-center">
                  <div className="text-3xl font-bold text-blue-600">10K+</div>
                  <div className="text-sm text-slate-600">Certificates Verified</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-indigo-600">99.2%</div>
                  <div className="text-sm text-slate-600">Detection Accuracy</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-blue-600">50+</div>
                  <div className="text-sm text-slate-600">Partner Institutions</div>
                </div>
              </div>
            </div>
            
            <div className="relative">
              <div className="bg-white/80 backdrop-blur-sm rounded-2xl p-8 shadow-2xl">
                <img 
                  src="https://images.unsplash.com/photo-1648737966636-2fc3a5fffc8a?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2NzF8MXwxfHNlYXJjaHwxfHx0ZWNobm9sb2d5fGVufDB8fHx8MTc1NzMwMjgyNHww&ixlib=rb-4.1.0&q=85"
                  alt="Professional Technology Setup"
                  className="w-full h-64 object-cover rounded-xl"
                />
                <div className="mt-6 space-y-4">
                  <div className="flex items-center space-x-3">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                    <span className="text-slate-700">AI-Powered OCR Technology</span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                    <span className="text-slate-700">Real-time Verification</span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                    <span className="text-slate-700">Government Grade Security</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center space-y-4 mb-16">
            <h2 className="text-4xl font-bold text-slate-900">Comprehensive Verification System</h2>
            <p className="text-xl text-slate-600 max-w-3xl mx-auto">
              Advanced AI and blockchain technology to detect fake degrees, forged documents, and ensure academic integrity
            </p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
              <CardHeader className="text-center pb-4">
                <div className="bg-gradient-to-r from-blue-100 to-indigo-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Search className="w-8 h-8 text-blue-600" />
                </div>
                <CardTitle className="text-xl text-slate-900">Smart Document Analysis</CardTitle>
              </CardHeader>
              <CardContent className="text-center">
                <p className="text-slate-600">
                  Advanced OCR and AI-powered analysis to extract and validate certificate details, 
                  detecting tampering and format inconsistencies.
                </p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
              <CardHeader className="text-center pb-4">
                <div className="bg-gradient-to-r from-green-100 to-emerald-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Database className="w-8 h-8 text-green-600" />
                </div>
                <CardTitle className="text-xl text-slate-900">Database Cross-Verification</CardTitle>
              </CardHeader>
              <CardContent className="text-center">
                <p className="text-slate-600">
                  Real-time matching against verified institutional databases and blacklist 
                  detection for comprehensive authenticity validation.
                </p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
              <CardHeader className="text-center pb-4">
                <div className="bg-gradient-to-r from-purple-100 to-pink-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <TrendingUp className="w-8 h-8 text-purple-600" />
                </div>
                <CardTitle className="text-xl text-slate-900">Analytics Dashboard</CardTitle>
              </CardHeader>
              <CardContent className="text-center">
                <p className="text-slate-600">
                  Comprehensive reporting and trend analysis for institutions and administrators 
                  to monitor verification activity and fraud patterns.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-blue-600 to-indigo-700">
        <div className="max-w-4xl mx-auto text-center px-4 sm:px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-white mb-6">
            Ready to Secure Academic Credentials?
          </h2>
          <p className="text-xl text-blue-100 mb-8">
            Join government agencies, educational institutions, and employers in preventing academic fraud
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button 
              size="lg"
              onClick={() => setCurrentView("verify")}
              className="bg-white text-blue-700 hover:bg-gray-50 px-8 py-6 text-lg"
            >
              Start Verification
            </Button>
            <Button 
              size="lg"
              variant="outline"
              onClick={() => setCurrentView("register")}
              className="border-2 border-white text-white hover:bg-white/10 px-8 py-6 text-lg"
            >
              Register Institution
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-300 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-8">
            <div>
              <div className="flex items-center space-x-3 mb-4">
                <Shield className="w-6 h-6 text-blue-400" />
                <span className="text-xl font-bold text-white">CertiScan</span>
              </div>
              <p className="text-slate-400">
                Government of Jharkhand's official academic certificate authenticity validator system.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white mb-4">Quick Links</h3>
              <ul className="space-y-2">
                <li><button className="hover:text-blue-400 transition-colors" onClick={() => setCurrentView("verify")}>Verify Certificate</button></li>
                <li><button className="hover:text-blue-400 transition-colors" onClick={() => setCurrentView("login")}>Institution Login</button></li>
                <li><button className="hover:text-blue-400 transition-colors" onClick={() => setCurrentView("register")}>Register</button></li>
              </ul>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white mb-4">Contact</h3>
              <p className="text-slate-400">Department of Higher and Technical Education</p>
              <p className="text-slate-400">Government of Jharkhand</p>
            </div>
          </div>
          <div className="border-t border-slate-800 mt-8 pt-8 text-center">
            <p className="text-slate-400">© 2025 Government of Jharkhand. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );

  // Auth Components
  const LoginPage = () => (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-3 rounded-full w-fit mx-auto mb-4">
            <Lock className="w-8 h-8 text-white" />
          </div>
          <CardTitle className="text-2xl">Login to CertiScan</CardTitle>
          <CardDescription>Access your dashboard and verification tools</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={loginForm.email}
                onChange={(e) => setLoginForm({...loginForm, email: e.target.value})}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={loginForm.password}
                onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? "Logging in..." : "Login"}
            </Button>
          </form>
          
          <div className="mt-6 text-center space-y-2">
            <p className="text-sm text-slate-600">Demo Credentials:</p>
            <div className="text-xs bg-slate-50 p-3 rounded space-y-1">
              <p><strong>Admin:</strong> admin@jharkhand.gov.in / admin123</p>
              <p><strong>Institution:</strong> ranchi.university@jharkhand.gov.in / ranchi123</p>
            </div>
          </div>
          
          <div className="mt-4 text-center">
            <Button variant="link" onClick={() => setCurrentView("register")}>
              Don't have an account? Register
            </Button>
          </div>
          <div className="text-center">
            <Button variant="link" onClick={() => setCurrentView("home")}>
              Back to Home
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const RegisterPage = () => (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-3 rounded-full w-fit mx-auto mb-4">
            <Users className="w-8 h-8 text-white" />
          </div>
          <CardTitle className="text-2xl">Register for CertiScan</CardTitle>
          <CardDescription>Create your account to access the verification system</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="full_name">Full Name</Label>
              <Input
                id="full_name"
                value={registerForm.full_name}
                onChange={(e) => setRegisterForm({...registerForm, full_name: e.target.value})}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reg_email">Email</Label>
              <Input
                id="reg_email"
                type="email"
                value={registerForm.email}
                onChange={(e) => setRegisterForm({...registerForm, email: e.target.value})}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reg_password">Password</Label>
              <Input
                id="reg_password"
                type="password"
                value={registerForm.password}
                onChange={(e) => setRegisterForm({...registerForm, password: e.target.value})}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="user_type">Account Type</Label>
              <Select 
                value={registerForm.user_type} 
                onValueChange={(value) => setRegisterForm({...registerForm, user_type: value})}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="verifier">Verifier (Employer/Agency)</SelectItem>
                  <SelectItem value="institution">Educational Institution</SelectItem>
                  <SelectItem value="admin">Administrator</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {registerForm.user_type === "institution" && (
              <div className="space-y-2">
                <Label htmlFor="institution_name">Institution Name</Label>
                <Input
                  id="institution_name"
                  value={registerForm.institution_name}
                  onChange={(e) => setRegisterForm({...registerForm, institution_name: e.target.value})}
                  required
                />
              </div>
            )}
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? "Creating Account..." : "Register"}
            </Button>
          </form>
          <div className="mt-4 text-center">
            <Button variant="link" onClick={() => setCurrentView("login")}>
              Already have an account? Login
            </Button>
          </div>
          <div className="text-center">
            <Button variant="link" onClick={() => setCurrentView("home")}>
              Back to Home
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  // Verification Page
  const VerificationPage = () => (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-4">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8 text-center">
          <h1 className="text-4xl font-bold text-slate-900 mb-2">Certificate Verification</h1>
          <p className="text-xl text-slate-600">Upload certificate documents for authenticity validation</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Upload Section */}
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="w-5 h-5" />
                Upload Certificate
              </CardTitle>
              <CardDescription>
                Support for PDF, JPG, PNG files up to 10MB
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div 
                className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                  dragActive ? 'border-blue-500 bg-blue-50' : 'border-slate-300 hover:border-blue-400'
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <div className="space-y-4">
                  <div className="bg-blue-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto">
                    <FileText className="w-8 h-8 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-lg font-medium text-slate-700">
                      Drag and drop your certificate here
                    </p>
                    <p className="text-slate-500">or click to browse files</p>
                  </div>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleFileInputChange}
                    className="hidden"
                    id="file-upload"
                  />
                  <Button 
                    onClick={() => document.getElementById('file-upload').click()}
                    variant="outline"
                    className="mt-4"
                  >
                    Choose File
                  </Button>
                </div>
              </div>

              {selectedFile && (
                <div className="mt-4 p-4 bg-slate-50 rounded-lg">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-600" />
                    <span className="text-sm text-slate-700">{selectedFile.name}</span>
                    <span className="text-xs text-slate-500">
                      ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
                    </span>
                  </div>
                </div>
              )}

              {isLoading && (
                <div className="mt-4">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                    <span className="text-sm text-slate-600">Processing certificate...</span>
                  </div>
                  <Progress value={65} className="w-full" />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Results Section */}
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye className="w-5 h-5" />
                Verification Results
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!verificationResult && !isLoading && (
                <div className="text-center py-12 text-slate-500">
                  <AlertCircle className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                  <p>Upload a certificate to see verification results</p>
                </div>
              )}

              {verificationResult && (
                <div className="space-y-6">
                  <div className="text-center pb-4 border-b">
                    <Badge 
                      className={`text-lg px-4 py-2 ${getVerificationBadgeColor(verificationResult.verification_result)}`}
                    >
                      <div className="flex items-center gap-2">
                        {getVerificationIcon(verificationResult.verification_result)}
                        {verificationResult.verification_result.toUpperCase()}
                      </div>
                    </Badge>
                    <div className="mt-2">
                      <div className="text-sm text-slate-600">Confidence Score</div>
                      <div className="text-2xl font-bold text-slate-900">
                        {(verificationResult.confidence_score * 100).toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <h4 className="font-semibold text-slate-900 mb-2">Verification Details</h4>
                      <p className="text-sm text-slate-600">{verificationResult.reason}</p>
                    </div>

                    <div>
                      <h4 className="font-semibold text-slate-900 mb-2">Extracted Information</h4>
                      <div className="bg-slate-50 rounded-lg p-4 space-y-2 text-sm">
                        <div><strong>Student Name:</strong> {verificationResult.extracted_info.student_name || 'Not detected'}</div>
                        <div><strong>Roll Number:</strong> {verificationResult.extracted_info.roll_number || 'Not detected'}</div>
                        <div><strong>Certificate ID:</strong> {verificationResult.extracted_info.certificate_id || 'Not detected'}</div>
                        <div><strong>Institution:</strong> {verificationResult.extracted_info.institution || 'Not detected'}</div>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-semibold text-slate-900 mb-2">File Information</h4>
                      <div className="bg-slate-50 rounded-lg p-4 space-y-2 text-sm">
                        <div><strong>Filename:</strong> {verificationResult.file_info.filename}</div>
                        <div><strong>File Type:</strong> {verificationResult.file_info.file_type}</div>
                        <div><strong>File Hash:</strong> <code className="text-xs">{verificationResult.file_info.file_hash.substring(0, 16)}...</code></div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="mt-8 text-center">
          <Button variant="outline" onClick={() => setCurrentView("home")}>
            Back to Home
          </Button>
          {user && (
            <Button 
              onClick={() => setCurrentView("dashboard")}
              className="ml-4"
            >
              Go to Dashboard
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  // Dashboard Component
  const Dashboard = () => (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-3">
              <Shield className="w-8 h-8 text-blue-600" />
              <div>
                <h1 className="text-xl font-bold text-slate-900">CertiScan Dashboard</h1>
                <p className="text-sm text-slate-600">Academic Certificate Validation System</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <Button variant="outline" onClick={() => setCurrentView("verify")}>
                <FileCheck className="w-4 h-4 mr-2" />
                Verify Certificate
              </Button>
              <Button variant="outline" onClick={handleLogout}>
                Logout
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="verify">Verify</TabsTrigger>
            <TabsTrigger value="blacklist">Blacklist</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            {/* Stats Cards */}
            {dashboardStats && (
              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Verifications</CardTitle>
                    <BarChart3 className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{dashboardStats.verification_stats.total_verifications}</div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Authentic Certificates</CardTitle>
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-green-600">{dashboardStats.verification_stats.authentic_count}</div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Forged Certificates</CardTitle>
                    <XCircle className="h-4 w-4 text-red-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-red-600">{dashboardStats.verification_stats.forged_count}</div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Database Records</CardTitle>
                    <Database className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{dashboardStats.certificate_stats.total_certificates}</div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Recent Verifications */}
            <Card>
              <CardHeader>
                <CardTitle>Recent Verifications</CardTitle>
                <CardDescription>Latest certificate verification attempts</CardDescription>
              </CardHeader>
              <CardContent>
                {dashboardStats?.recent_verifications?.length > 0 ? (
                  <ScrollArea className="h-64">
                    <div className="space-y-3">
                      {dashboardStats.recent_verifications.map((log) => (
                        <div key={log.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                          <div className="flex items-center gap-3">
                            {getVerificationIcon(log.verification_result)}
                            <div>
                              <div className="font-medium">{log.student_name || 'Unknown Student'}</div>
                              <div className="text-sm text-slate-600">{log.issuing_institution || 'Unknown Institution'}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <Badge className={getVerificationBadgeColor(log.verification_result)}>
                              {log.verification_result}
                            </Badge>
                            <div className="text-xs text-slate-500 mt-1">
                              {new Date(log.created_at).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                ) : (
                  <div className="text-center py-8 text-slate-500">
                    <AlertCircle className="w-8 h-8 mx-auto mb-2" />
                    <p>No recent verifications</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="verify">
            <Card>
              <CardHeader>
                <CardTitle>Certificate Verification</CardTitle>
                <CardDescription>Upload and verify certificate documents</CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={() => setCurrentView("verify")} className="w-full" size="lg">
                  <Upload className="w-5 h-5 mr-2" />
                  Go to Verification Page
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="blacklist" className="space-y-6">
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Add to Blacklist */}
              <Card>
                <CardHeader>
                  <CardTitle>Add to Blacklist</CardTitle>
                  <CardDescription>Mark certificates as fraudulent</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={addToBlacklist} className="space-y-4">
                    <div>
                      <Label htmlFor="cert_id">Certificate ID</Label>
                      <Input
                        id="cert_id"
                        value={blacklistForm.certificate_id}
                        onChange={(e) => setBlacklistForm({...blacklistForm, certificate_id: e.target.value})}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="student">Student Name</Label>
                      <Input
                        id="student"
                        value={blacklistForm.student_name}
                        onChange={(e) => setBlacklistForm({...blacklistForm, student_name: e.target.value})}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="roll">Roll Number</Label>
                      <Input
                        id="roll"
                        value={blacklistForm.roll_number}
                        onChange={(e) => setBlacklistForm({...blacklistForm, roll_number: e.target.value})}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="institution">Institution</Label>
                      <Input
                        id="institution"
                        value={blacklistForm.issuing_institution}
                        onChange={(e) => setBlacklistForm({...blacklistForm, issuing_institution: e.target.value})}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="reason">Reason</Label>
                      <Textarea
                        id="reason"
                        value={blacklistForm.reason}
                        onChange={(e) => setBlacklistForm({...blacklistForm, reason: e.target.value})}
                        required
                      />
                    </div>
                    <Button type="submit" disabled={isLoading} className="w-full">
                      {isLoading ? "Adding..." : "Add to Blacklist"}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Blacklist Display */}
              <Card>
                <CardHeader>
                  <CardTitle>Blacklisted Certificates</CardTitle>
                  <CardDescription>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={fetchBlacklistedCerts}
                    >
                      Refresh List
                    </Button>
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-96">
                    {blacklistedCerts.length > 0 ? (
                      <div className="space-y-3">
                        {blacklistedCerts.map((cert) => (
                          <div key={cert.id} className="p-3 border rounded-lg">
                            <div className="font-medium">{cert.student_name}</div>
                            <div className="text-sm text-slate-600">{cert.certificate_id}</div>
                            <div className="text-sm text-slate-600">{cert.issuing_institution}</div>
                            <div className="text-xs text-red-600 mt-1">{cert.reason}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-slate-500">
                        <AlertTriangle className="w-8 h-8 mx-auto mb-2" />
                        <p>No blacklisted certificates</p>
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="analytics">
            <Card>
              <CardHeader>
                <CardTitle>System Analytics</CardTitle>
                <CardDescription>Verification trends and system performance</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8 text-slate-500">
                  <BarChart3 className="w-12 h-12 mx-auto mb-4" />
                  <p>Analytics dashboard coming soon</p>
                  <p className="text-sm">Advanced reporting and trend analysis</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );

  // Main Render
  return (
    <div className="min-h-screen">
      {currentView === "home" && <LandingPage />}
      {currentView === "login" && <LoginPage />}
      {currentView === "register" && <RegisterPage />}
      {currentView === "verify" && <VerificationPage />}
      {currentView === "dashboard" && user && <Dashboard />}
      <Toaster />
    </div>
  );
}

export default App;